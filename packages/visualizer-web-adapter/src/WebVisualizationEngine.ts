/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { PluginError } from '@salesforce/metadata-core-sdk';
import {
  WebviewMessageType,
  ErrorCategory,
  applyDocumentLang,
  normalizeLocale,
} from '@salesforce/metadata-core-sdk';
import {
  isDesignSystemTheme,
  type DesignSystemTheme,
} from '@salesforce/metadata-core-sdk/design-system';
import type { PluginManager, VisualizationEngine } from '@salesforce/metadata-visualizer-core';
import { injectBootstrap } from './internal/htmlPipeline.js';
import { inlineAssets } from './internal/assetInliner.js';
import { BROWSER_IFRAME_BOOTSTRAP, WEB_SCROLLBAR_OVERRIDE_CSS } from './internal/constants.js';
import { BundledPluginAssetReader } from './pluginAssets/BundledPluginAssetReader.js';
import type { HttpAsset } from './types/HttpAsset.js';
import type { PluginInfo } from './types/PluginInfo.js';
import type { VisualizeOutcome } from './types/VisualizeOutcome.js';
import type { PluginDataUpdateMessage } from './types/PluginDataUpdateMessage.js';

/**
 * Internal construction parameters used by the factory. Not part of the
 * public API — consumers always go through `createWebVisualizationEngine`.
 *
 * @internal
 */
export interface WebVisualizationEngineDeps {
  framework: VisualizationEngine;
  pluginManager: PluginManager;
  pluginAssetReader: BundledPluginAssetReader;
}

/**
 * Options for {@link WebVisualizationEngine.visualizeMetadata}.
 */
export interface VisualizeMetadataOptions {
  /**
   * Optional theme name. If omitted, returns the default (dark-fallback)
   * bundle — byte-for-byte identical to the pre-theme behavior. A value that
   * is not a known theme is rejected with a `Validation` error rather than
   * silently falling back.
   */
  theme?: DesignSystemTheme;
  /**
   * Optional BCP 47 / Salesforce locale (e.g. `fr`, `pt-BR`, `zh_CN`, `ar`) of
   * the end user. It is stamped onto the bundle as `<html lang dir>`, which is
   * how plugin UIs pick their bundled translations. If omitted the bundle is
   * English. A malformed value is rejected with a `Validation` error rather
   * than silently falling back, matching `theme`.
   */
  locale?: string;
}

/**
 * Browser/HTTP platform adapter for the visualization framework.
 * Provides methods to generate self-contained HTML bundles and parse metadata
 * for embedding in iframes. All methods are safe to call concurrently.
 */
export class WebVisualizationEngine {
  // This adapter currently exposes only file-backed parsing. If a payload API is
  // added later, it must introduce an explicit payload result/update contract
  // instead of manufacturing a file path for an in-memory source.
  private readonly framework: VisualizationEngine;
  private readonly pluginManager: PluginManager;
  private readonly assetReader: BundledPluginAssetReader;
  /** Tracks whether dispose() has been called to prevent use-after-dispose */
  private disposed = false;
  /** Per-file monotonic counter for fileId. Date.now() collides under sub-ms concurrent calls. */
  private readonly fileIdCounters = new Map<string, number>();

  /**
   * Construct an engine.
   *
   * **Use `createWebVisualizationEngine()` instead.** This constructor is exposed
   * only for the factory and internal tests, and it asserts an ownership contract
   * that is easy to misuse:
   *
   * - The injected `framework` (and its `ErrorManager`) is **owned** by the
   *   resulting engine. Calling `dispose()` tears it down — including any error
   *   listeners registered by other code on the same instance.
   * - Therefore the framework must be dedicated to this engine. Sharing one
   *   `VisualizationEngine` between a `WebVisualizationEngine` and another
   *   adapter (e.g. the VS Code adapter) will break the other adapter when this
   *   engine is disposed.
   *
   * @internal
   */
  constructor(deps: WebVisualizationEngineDeps) {
    this.framework = deps.framework;
    this.pluginManager = deps.pluginManager;
    this.assetReader = deps.pluginAssetReader;
  }

  /**
   * Generate a complete HTML bundle for a plugin's visualization UI.
   * Returns a self-contained HTML file with all assets (JS, CSS, platform styles) inlined,
   * ready to be embedded in an iframe. No metadata parsing occurs — this generates the static UI shell.
   *
   * @param pluginId - ID of the registered plugin to generate bundle for
   * @param options - Optional bundle options. `theme` selects a design-system
   *   theme (e.g. `'light'`); omitting it yields the default dark-fallback bundle.
   *   `locale` sets the plugin UI language (e.g. `'fr'`); omitting it yields English.
   * @returns Object containing the bundle (null if failed) and error (null if successful)
   *
   * @example
   * ```typescript
   * // Default (dark-fallback) bundle
   * const { bundle, error } = await engine.visualizeMetadata('flexipage-visualizer');
   *
   * // Light theme bundle
   * const { bundle, error } = await engine.visualizeMetadata('flexipage-visualizer', { theme: 'light' });
   *
   * if (error) {
   *   console.error('Bundle generation failed:', error.message);
   *   res
   *     .status(
   *       error.category === 'Validation' ? 400 : error.category === 'Configuration' ? 404 : 500
   *     )
   *     .json({ error: error.message });
   * } else if (bundle) {
   *   res.type(bundle.contentType).send(bundle.body);
   * }
   * ```
   */
  async visualizeMetadata(
    pluginId: string,
    options?: VisualizeMetadataOptions
  ): Promise<{
    bundle: HttpAsset<string> | null;
    error: PluginError | null;
  }> {
    this.assertNotDisposed();

    // Fail fast on invalid plugin IDs to avoid downstream errors
    if (!pluginId || pluginId.trim().length === 0) {
      return {
        bundle: null,
        error: {
          message: 'pluginId is null or empty',
          category: ErrorCategory.Validation,
        },
      };
    }

    // Reject an unknown theme up front — before any plugin verification or asset
    // read — so a bad theme never touches the filesystem. No silent fallback:
    // an invalid theme is a caller error, consistent with the error-first boundary.
    if (options?.theme !== undefined && !isDesignSystemTheme(options.theme)) {
      return {
        bundle: null,
        error: {
          message: `Invalid theme: ${options.theme}`,
          category: ErrorCategory.Validation,
        },
      };
    }

    // Same contract for locale: a malformed value is a caller error, not a silent
    // English fallback.
    const locale = options?.locale === undefined ? undefined : normalizeLocale(options.locale);
    if (options?.locale !== undefined && locale === null) {
      return {
        bundle: null,
        error: {
          message: `Invalid locale: ${options.locale}`,
          category: ErrorCategory.Validation,
        },
      };
    }

    // Verify plugin is registered before attempting asset read
    if (!this.requireKnownPlugin(pluginId)) {
      return {
        bundle: null,
        error: {
          message: `No plugin found for pluginId: ${pluginId}`,
          category: ErrorCategory.Configuration,
        },
      };
    }
    try {
      // Build self-contained HTML bundle: inline all assets to eliminate external requests
      let html = await this.assetReader.readPluginIndexHtml(pluginId);
      // Append a web-only scrollbar override after the platform CSS so it wins by
      // source order. The design-system CSS is authored for the VS Code webview and
      // paints an always-visible solid-grey scrollbar on the plain web (its
      // `--vscode-scrollbarSlider-*` variables are undefined there, so the opaque
      // literal fallback shows). This makes the scrollbar thin/auto-hiding on the web
      // without touching the plugin, core-sdk, or the VS Code path. See RCA:
      // "Schema ERD Scrollbar — VS Code vs App Studio".
      const platformCss =
        (await this.assetReader.readDesignSystemCss(options?.theme)) +
        '\n' +
        WEB_SCROLLBAR_OVERRIDE_CSS;
      html = await inlineAssets(html, pluginId, this.assetReader, platformCss);
      // Bootstrap script enables host-plugin postMessage communication
      html = injectBootstrap(html, BROWSER_IFRAME_BOOTSTRAP);
      if (locale) {
        html = applyDocumentLang(html, locale);
      }

      return {
        bundle: {
          contentType: 'text/html; charset=utf-8',
          body: html,
          // Bundle is the static plugin UI shell + themed CSS (no per-user / per-org
          // data — that flows separately via getParsedMetadata + postMessage). The
          // shell is keyed by (pluginId, theme), but the theme is chosen via the
          // options parameter, not the URL — so the same URL can yield different
          // bodies. We therefore drop `immutable`: with it, a client that fetched the
          // default bundle and later requests light for the same plugin would be
          // served the stale cached copy. `public, max-age=86400` still allows a day
          // of caching but lets the client revalidate after that or on hard refresh.
          // Multi-theme callers should vary their own cache key by theme. The same
          // holds for `locale`: callers must vary their cache key by (theme, locale).
          cacheControl: 'public, max-age=86400',
        },
        error: null,
      };
    } catch (err) {
      // Asset reading or inlining failed (missing plugin files, corrupt assets, etc.)
      return {
        bundle: null,
        error: {
          message: err instanceof Error ? err.message : 'Failed to generate bundle',
          category: ErrorCategory.Runtime,
          // Include the theme so a themed-read failure (e.g. a missing theme
          // sheet) is distinguishable from a default-read failure by context.
          context: {
            pluginId: pluginId,
            theme: options?.theme ?? 'default',
            ...(options?.locale !== undefined && { locale: options.locale }),
          },
          stackTrace: err instanceof Error ? err.stack : undefined,
        },
      };
    }
  }

  /**
   * Parse a metadata file and return the visualization outcome.
   * Finds the appropriate plugin by file pattern, parses the file, and returns structured data.
   * Handles error capturing for concurrent-safe execution (multiple calls won't interfere).
   *
   * @param metadataFilePath - Path to the metadata file to parse
   * @returns VisualizeOutcome containing either parsed result or error
   *
   * @example
   * ```typescript
   * const outcome = await engine.getParsedMetadata('force-app/main/default/flexipages/Home.flexipage');
   * if (outcome.error) {
   *   console.error('Parse failed:', outcome.error.message);
   * } else {
   *   console.log('Parsed data:', outcome.result.data);
   * }
   * ```
   */
  async getParsedMetadata(metadataFilePath: string): Promise<VisualizeOutcome> {
    this.assertNotDisposed();

    // Fail fast on invalid paths to avoid downstream parsing errors
    if (!metadataFilePath || metadataFilePath.trim().length === 0) {
      return {
        result: null,
        error: {
          message: 'Invalid file path',
          category: ErrorCategory.Validation,
        },
      };
    }

    const errorManager = this.framework.getErrorManager();
    const invocationId = (
      globalThis as unknown as { crypto: { randomUUID(): string } }
    ).crypto.randomUUID();
    let captured: PluginError | null = null;

    // Per-invocation filter ensures this listener only sees errors reported by
    // our own visualize() call, even when other requests run concurrently.
    const unsubscribe = errorManager.onErrorReported(
      (err: PluginError) => {
        captured = err;
      },
      { invocationId }
    );

    try {
      const result = await this.framework.visualize(metadataFilePath, invocationId);

      return {
        result,
        error: result ? null : captured,
      };
    } finally {
      unsubscribe();
    }
  }

  /**
   * Parse metadata and generate an update message for posting to an existing plugin iframe.
   * Use this when file content changes and you need to push updates to a loaded iframe
   * without regenerating the entire bundle. Plugins receive updates via onDataUpdate().
   *
   * @param metadataFilePath - Path to the metadata file to parse
   * @returns Object containing error (if any) and pluginDataUpdateMessage (null if parsing failed)
   *
   * @example
   * ```typescript
   * // File watcher integration
   * watcher.on('change', async (filePath) => {
   *   const { error, pluginDataUpdateMessage } = await engine.getUpdatedParsedMetadata(filePath);
   *   if (pluginDataUpdateMessage) {
   *     iframeWindow.postMessage(pluginDataUpdateMessage, '*');
   *   }
   * });
   * ```
   */
  async getUpdatedParsedMetadata(metadataFilePath: string): Promise<{
    error: PluginError | null;
    pluginDataUpdateMessage: PluginDataUpdateMessage | null;
  }> {
    this.assertNotDisposed();

    // Delegates to getParsedMetadata for validation and parsing, then wraps result as update message
    const outcome = await this.getParsedMetadata(metadataFilePath);
    const pluginDataUpdateMessage = this.createDataUpdateMessage(outcome);
    return { error: outcome.error, pluginDataUpdateMessage };
  }

  /**
   * Release all resources held by the engine.
   * After calling this method, the engine instance should not be used.
   * Safe to call multiple times (idempotent).
   *
   * **Disposes the underlying framework.** The engine takes ownership of the
   * `VisualizationEngine` passed to its constructor (or built by the factory),
   * including its `ErrorManager`. Do not share that framework with another
   * adapter — it will be torn down here.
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
    this.fileIdCounters.clear();
    // Framework owns the ErrorManager and disposes it as part of framework.dispose().
    this.framework.dispose();
  }

  /**
   * Create a PLUGIN_DATA_UPDATE message for posting to a loaded plugin iframe.
   * Per-file monotonic counter guarantees a unique, ordered fileId per update,
   * even under sub-millisecond concurrent calls (Date.now() can collide).
   *
   * @param outcome - Visualization outcome with parsed data
   * @returns Message ready to be posted via iframe.contentWindow.postMessage(), or null if parsing failed
   */
  private createDataUpdateMessage(outcome: VisualizeOutcome): PluginDataUpdateMessage | null {
    if (!outcome.result) {
      return null;
    }

    // Extract filename from full path (plugins often display just the filename, not full path)
    const filePath = outcome.result.source.filePath;
    const fileName = filePath.split('/').pop() || filePath;
    const nextSeq = (this.fileIdCounters.get(filePath) ?? 0) + 1;
    this.fileIdCounters.set(filePath, nextSeq);
    return {
      type: WebviewMessageType.PLUGIN_DATA_UPDATE,
      payload: {
        data: outcome.result.data,
        context: {
          kind: 'file',
          filePath,
          fileName: fileName,
        },
        fileId: `${filePath}@${nextSeq}`,
        // Forward the SelectionGraph nodes on the live-update path too, mirroring
        // the initial PLUGIN_DATA_RESPONSE. Without this a web/AppStudio host using
        // getUpdatedParsedMetadata for file-watch updates sees vibe-edit ON at first
        // render but the selection UI vanishes on the next file change, because the
        // update payload would have no selectableNodes and isVibeEditAvailable([])
        // returns false. Undefined for plugins that don't opt into SelectionGraph.
        selectableNodes: outcome.result.selectableNodes,
      },
    };
  }

  /**
   * List the enabled, successfully loaded plugins registered with this engine.
   * Project-independent: does not depend on any workspace contents. Reads the
   * engine's already-loaded plugin manager; nothing is loaded.
   *
   * @returns Info for each registered plugin.
   * @throws If the engine is disposed or its plugin manager is missing.
   */
  getAllVisualizablePlugins(): PluginInfo[] {
    this.assertNotDisposed();
    if (!this.pluginManager) {
      throw new Error('WebVisualizationEngine has no plugin manager');
    }
    return this.pluginManager.getAllVisualizerPlugins().map((p) => toPluginInfo(p.metadata));
  }

  /**
   * Find the registered plugin that handles a given file.
   * Matches file against plugin patterns (e.g., *.flexipage, *.object, *-meta.xml).
   *
   * @param metadataFile - Filename (e.g., 'Home.flexipage') or full path to match
   * @returns PluginInfo if a matching plugin is found, null otherwise
   */
  getPlugin(metadataFile: string): PluginInfo | null {
    const match = this.pluginManager.findVisualizerPluginForFile(metadataFile);
    return match ? toPluginInfo(match.metadata) : null;
  }

  /**
   * Verify a plugin is registered before attempting to use it.
   * Prevents asset read failures for non-existent plugins.
   */
  private requireKnownPlugin(pluginId: string): boolean {
    return this.pluginManager.getAllVisualizerPlugins().some((p) => p.metadata.id === pluginId);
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
 * Renames 'name' to 'displayName' for consistency with HTTP API conventions.
 *
 * @internal Exported for `createWebVisualizationEngine.ts` only; not part of the public API.
 */
export function toPluginInfo(meta: {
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
