/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { PluginError } from '@salesforce/metadata-core-sdk';
import { WebviewMessageType, ErrorCategory } from '@salesforce/metadata-core-sdk';
import type { PluginManager, VisualizationEngine } from '@salesforce/metadata-visualizer-core';
import { injectBootstrap } from './internal/htmlPipeline.js';
import { inlineAssets } from './internal/assetInliner.js';
import { BROWSER_IFRAME_BOOTSTRAP } from './internal/constants.js';
import { BundledPluginAssetReader } from './pluginAssets/BundledPluginAssetReader.js';
import type { HttpAsset } from './types/HttpAsset.js';
import type { PluginInfo } from './types/PluginInfo.js';
import type { VisualizeOutcome } from './types/VisualizeOutcome.js';
import type { PluginDataUpdateMessage } from './types/PluginDataUpdateMessage.js';

/**
 * Internal construction parameters used by the factory. Not part of the
 * public API — consumers always go through `createWebVisualizationEngine`.
 */
export interface WebVisualizationEngineDeps {
  framework: VisualizationEngine;
  pluginManager: PluginManager;
  pluginAssetReader: BundledPluginAssetReader;
}

/**
 * Browser/HTTP platform adapter for the visualization framework.
 * Provides methods to generate self-contained HTML bundles and parse metadata
 * for embedding in iframes. All methods are safe to call concurrently.
 */
export class WebVisualizationEngine {
  private readonly framework: VisualizationEngine;
  private readonly pluginManager: PluginManager;
  private readonly assetReader: BundledPluginAssetReader;
  /** Tracks whether dispose() has been called to prevent use-after-dispose */
  private disposed = false;

  constructor(deps: WebVisualizationEngineDeps) {
    this.framework = deps.framework;
    this.pluginManager = deps.pluginManager;
    this.assetReader = deps.pluginAssetReader;
  }

  /**
   * Generate a complete HTML bundle for visualizing metadata.
   * Returns a self-contained HTML file with all assets (JS, CSS, platform styles) inlined,
   * ready to be embedded in an iframe. Returns structured error information when generation fails.
   *
   * @param metadatafilePath - Path to the metadata file to visualize
   * @returns Object containing the bundle (null if failed) and error (null if successful)
   *
   * @example
   * ```typescript
   * const { bundle, error } = await engine.visualizeMetadata('path/to/file.flexipage');
   * if (error) {
   *   console.error('Bundle generation failed:', error.message);
   *   res.status(415).json({ error: error.message });
   * } else if (bundle) {
   *   res.type(bundle.contentType).send(bundle.body);
   * }
   * ```
   */
  async visualizeMetadata(metadatafilePath: string): Promise<{
    bundle: HttpAsset<string> | null;
    error: PluginError | null;
  }> {
    this.assertNotDisposed();

    if (!metadatafilePath || metadatafilePath.trim().length === 0) {
      return {
        bundle: null,
        error: {
          message: 'Invalid file path',
          category: ErrorCategory.Configuration,
        },
      };
    }

    // Extract filename for plugin matching (plugins match on file patterns like *.flexipage)
    const fileName = metadatafilePath.split('/').pop() || metadatafilePath;
    const plugin = this.findPluginForFileName(fileName);

    if (!plugin) {
      return {
        bundle: null,
        error: {
          message: `No plugin found to handle file: ${fileName}`,
          category: ErrorCategory.Configuration,
          context: { fileName, filePath: metadatafilePath },
        },
      };
    }

    try {
      // Build self-contained HTML bundle: inline all assets to eliminate external requests
      let html = await this.assetReader.readPluginIndexHtml(plugin.id);
      const platformCss = await this.assetReader.readDesignSystemCss();
      html = await inlineAssets(html, plugin.id, this.assetReader, platformCss);
      html = injectBootstrap(html, BROWSER_IFRAME_BOOTSTRAP);

      return {
        bundle: {
          contentType: 'text/html; charset=utf-8',
          body: html,
          cacheControl: 'public, max-age=3600',
        },
        error: null,
      };
    } catch (err) {
      // Asset reading or inlining failed (missing plugin, corrupt files, etc.)
      return {
        bundle: null,
        error: {
          message: err instanceof Error ? err.message : 'Failed to generate bundle',
          category: ErrorCategory.Runtime,
          context: { pluginId: plugin.id, fileName },
          stackTrace: err instanceof Error ? err.stack : undefined,
        },
      };
    }
  }

  /**
   * Parse metadata file and return the visualization outcome.
   * Handles error capturing for concurrent-safe execution.
   * Returns both parsed data (on success) and structured error information (on failure).
   *
   * @param metadatafilePath - Path to the metadata file to parse
   * @returns VisualizeOutcome containing either result or error
   *
   * @example
   * ```typescript
   * const outcome = await engine.getParsedMetadata('path/to/file.flexipage');
   * if (outcome.error) {
   *   console.error('Parse failed:', outcome.error.message);
   * } else {
   *   console.log('Parsed data:', outcome.result.data);
   * }
   * ```
   */
  async getParsedMetadata(metadatafilePath: string): Promise<VisualizeOutcome> {
    this.assertNotDisposed();

    if (!metadatafilePath || metadatafilePath.trim().length === 0) {
      return {
        result: null,
        error: {
          message: 'Invalid file path',
          category: ErrorCategory.Configuration,
        },
      };
    }

    const errorManager = this.framework.getErrorManager();
    let captured: PluginError | null = null;

    // Subscribe to errors for this request only (safe for concurrent calls)
    const unsubscribe: () => void = errorManager.onErrorReported((err: PluginError) => {
      captured = err;
    });

    try {
      errorManager.clearError();
      const result = await this.framework.visualize(metadatafilePath);

      return {
        result,
        error: result ? null : (captured ?? errorManager.getError()),
      };
    } finally {
      // Always clean up the listener to prevent memory leaks
      unsubscribe();
    }
  }

  /**
   * Parse metadata and generate an update message for posting to an existing plugin iframe.
   * This is used when the file content changes and the iframe needs to refresh its data
   * without reloading the entire bundle. The update message can be posted to the iframe
   * via postMessage, and plugins listening via onDataUpdate() will receive it.
   *
   * @param metadatafilePath - Path to the metadata file to parse
   * @returns Object containing error (if any) and pluginDataUpdateMessage (null if parsing failed)
   *
   * @example
   * ```typescript
   * const { error, pluginDataUpdateMessage } = await engine.getUpdatedParsedMetadata('path/to/file.flexipage');
   * if (error) {
   *   console.error('Update failed:', error.message);
   * } else if (pluginDataUpdateMessage) {
   *   // Post the message to the plugin iframe
   *   iframeWindow.postMessage(pluginDataUpdateMessage, '*');
   * }
   * ```
   */
  async getUpdatedParsedMetadata(metadatafilePath: string): Promise<{
    error: PluginError | null;
    pluginDataUpdateMessage: PluginDataUpdateMessage | null;
  }> {
    this.assertNotDisposed();

    const outcome = await this.getParsedMetadata(metadatafilePath);
    const pluginDataUpdateMessage = this.createDataUpdateMessage(outcome);
    return { error: outcome.error, pluginDataUpdateMessage };
  }

  /**
   * Release all resources held by the engine.
   * After calling this method, the engine instance should not be used.
   * Safe to call multiple times (idempotent).
   *
   * @example
   * ```typescript
   * process.on('SIGTERM', () => {
   *   engine.dispose();
   *   process.exit(0);
   * });
   * ```
   */
  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.framework.getErrorManager().dispose();
    this.framework.dispose();
  }

  /**
   * Create a PLUGIN_DATA_UPDATE message for posting to the plugin iframe.
   * Used when file content changes and the iframe needs to refresh without reloading.
   *
   * @param outcome - Visualization outcome with parsed data
   * @returns WebviewMessage ready to be posted to the iframe, or null if no result
   */
  private createDataUpdateMessage(outcome: VisualizeOutcome): PluginDataUpdateMessage | null {
    if (!outcome.result) {
      return null;
    }

    const fileName = outcome.result.filePath.split('/').pop() || outcome.result.filePath;

    // Timestamp-based fileId ensures plugins can detect content changes
    return {
      type: WebviewMessageType.PLUGIN_DATA_UPDATE,
      payload: {
        data: outcome.result.data,
        context: {
          filePath: outcome.result.filePath,
          fileName: fileName,
        },
        fileId: `${outcome.result.filePath}@${Date.now()}`,
      },
    };
  }

  /**
   * Find the registered plugin that handles a given file name.
   *
   * @param fileName - File name (without path) to match against plugin patterns
   * @returns PluginInfo if a match is found, null otherwise
   */
  private findPluginForFileName(fileName: string): PluginInfo | null {
    const match = this.pluginManager.findVisualizerPluginForFile(fileName);
    return match ? toPluginInfo(match.metadata) : null;
  }

  /** Guards against use-after-dispose by throwing an error */
  private assertNotDisposed(): void {
    if (this.disposed) {
      throw new Error('WebVisualizationEngine has been disposed');
    }
  }
}

/**
 * Convert framework plugin metadata to web adapter's PluginInfo format.
 * Normalizes optional fields and renames 'name' to 'displayName'.
 */
function toPluginInfo(meta: {
  id: string;
  name: string;
  filePatterns?: readonly string[];
  priority?: number;
}): PluginInfo {
  return {
    id: meta.id,
    displayName: meta.name,
    filePatterns: meta.filePatterns ?? [],
    priority: meta.priority,
  };
}
