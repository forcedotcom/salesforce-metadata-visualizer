/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { IPluginAssetReader, PluginError } from '@salesforce/metadata-core-sdk';
import type { PluginManager, VisualizationEngine } from '@salesforce/metadata-visualizer-core';
import type { IHostBridge } from './bridge/IHostBridge.js';
import { PluginNotFoundError } from './errors/index.js';
import { inferContentType } from './internal/contentTypes.js';
import {
  injectBootstrap,
  rewriteDistPlaceholders,
  rewritePluginAssetUrls,
} from './internal/htmlPipeline.js';
import { inlineAssets } from './internal/assetInliner.js';
import type { HtmlOptions } from './types/HtmlOptions.js';
import type { HttpAsset } from './types/HttpAsset.js';
import type { PluginInfo } from './types/PluginInfo.js';
import type { VisualizeOutcome } from './types/VisualizeOutcome.js';

/**
 * Internal construction parameters used by the factory. Not part of the
 * public API — consumers always go through `createWebVisualizationEngine`.
 */
export interface WebVisualizationEngineDeps {
  framework: VisualizationEngine;
  pluginManager: PluginManager;
  hostBridge: IHostBridge;
  pluginAssetReader: IPluginAssetReader;
}

/**
 * The adapter's public engine. Composed (not extended) over the framework's
 * `VisualizationEngine` so the public surface is exactly what consumers
 * need — no leaked internals.
 *
 * Key behaviors:
 *  - `visualize()` calls are safe for concurrent execution. Each call
 *    subscribes to error events independently, so parallel requests do not
 *    trample each other's error capture.
 *  - `getPluginIndexHtml()` runs the HTML pipeline (dist rewrite, asset
 *    URL rebase, bootstrap inject) so the consumer hands back a fully
 *    consumer-routable HTML string.
 *  - `getPluginAsset()` and `getDesignSystemCss()` return `HttpAsset`
 *    blobs the consumer writes to its response.
 */
export class WebVisualizationEngine {
  private readonly framework: VisualizationEngine;
  private readonly pluginManager: PluginManager;
  private readonly hostBridge: IHostBridge;
  private readonly assetReader: IPluginAssetReader;

  constructor(deps: WebVisualizationEngineDeps) {
    this.framework = deps.framework;
    this.pluginManager = deps.pluginManager;
    this.hostBridge = deps.hostBridge;
    this.assetReader = deps.pluginAssetReader;
  }

  /** All registered plugins, projected to public-facing metadata only. */
  listPlugins(): readonly PluginInfo[] {
    return this.pluginManager.getAllVisualizerPlugins().map((p) => toPluginInfo(p.metadata));
  }

  /**
   * Find the registered plugin that handles a given file name (no path
   * required — pure suffix matching against `filePatterns`).
   */
  findPluginForFileName(fileName: string): PluginInfo | null {
    const match = this.pluginManager.findVisualizerPluginForFile(fileName);
    return match ? toPluginInfo(match.metadata) : null;
  }

  /**
   * Visualize a single metadata file. Returns the framework's
   * `VisualizationResult` plus any captured `PluginError` from the
   * framework's `ErrorManager`, in-band.
   *
   * This method is safe for concurrent calls — each request subscribes to
   * error events independently using the multi-subscriber ErrorManager API.
   */
  async visualizeFile(filePath: string): Promise<VisualizeOutcome> {
    const errorManager = this.framework.getErrorManager();
    let captured: PluginError | null = null;

    // Subscribe to error events for THIS request (returns cleanup function)
    const unsubscribe: () => void = errorManager.onErrorReported((err: PluginError) => {
      captured = err;
    });

    try {
      // Clear any stale errors
      errorManager.clearError();

      // Run visualization (concurrent calls are now safe!)
      const result = await this.framework.visualize(filePath);

      return {
        result,
        error: result ? null : (captured ?? errorManager.getError()),
      };
    } finally {
      // Clean up THIS request's listener
      unsubscribe();
    }
  }

  /**
   * Get a fully self-contained HTML bundle with all assets inlined.
   * Perfect for iframe rendering — zero additional HTTP requests needed.
   *
   * This method:
   *  1. Reads the plugin's index.html
   *  2. Inlines the platform CSS (@dist/ references)
   *  3. Inlines all <script src="..."> as <script>...</script>
   *  4. Inlines all <link rel="stylesheet"> as <style>...</style>
   *  5. Injects the host bridge bootstrap script
   *
   * The result is a single HTML payload that renders immediately without
   * additional requests. Ideal for one-time iframe loads.
   *
   * Host can optionally add HTTP compression middleware (e.g., Express `compression`)
   * for significant size reduction with Brotli.
   *
   * @param pluginId - Plugin identifier (e.g., 'flexipage', 'schema')
   * @returns HttpAsset with HTML bundle
   * @throws `PluginNotFoundError` if `pluginId` is unknown
   *
   * @example
   * ```typescript
   * // Host route: GET /visualizer/:pluginId
   * app.get('/visualizer/:pluginId', async (req, res) => {
   *   const bundle = await engine.getSelfContainedPluginHtml(req.params.pluginId);
   *   res.type(bundle.contentType).send(bundle.body);
   * });
   *
   * // Or with compression middleware:
   * import compression from 'compression';
   * app.use(compression());
   * app.get('/visualizer/:pluginId', async (req, res) => {
   *   const bundle = await engine.getSelfContainedPluginHtml(req.params.pluginId);
   *   res.type(bundle.contentType).send(bundle.body); // Auto-compressed
   * });
   * ```
   */
  async getSelfContainedPluginHtml(pluginId: string): Promise<HttpAsset<string>> {
    this.requireKnownPlugin(pluginId);

    // Read the plugin's base HTML
    let html = await this.assetReader.readPluginIndexHtml(pluginId);

    // Read platform CSS for inlining
    const platformCss = await this.assetReader.readDesignSystemCss();

    // Inline all assets (platform CSS, plugin JS, plugin CSS)
    html = await inlineAssets(html, pluginId, this.assetReader, platformCss);

    // Inject the host bridge bootstrap script
    html = injectBootstrap(html, this.hostBridge.getBootstrapScript());

    return {
      contentType: 'text/html; charset=utf-8',
      body: html,
      cacheControl: 'public, max-age=3600',
    };
  }

  /**
   * Plugin's `index.html` ready to serve — bootstrap injected, `@dist/`
   * rewritten, plugin asset URLs rebased to URLs under `options.pluginUiBaseUrl`.
   *
   * **Default URL behavior:** If `options` is omitted or fields are undefined,
   * defaults to relative URLs that work behind reverse proxies:
   * - `platformAssetBaseUrl`: `'../../platform'`
   * - `pluginUiBaseUrl`: `'/ui/flexipage'`
   *
   * **Reverse proxy users:** Always use relative URLs (the defaults) to avoid
   * path prefix issues. See `HtmlOptions` docs for details.
   *
   * @param pluginId - Plugin identifier (e.g., 'flexipage', 'schema')
   * @param options - Optional URL configuration. Defaults to proxy-safe relative URLs.
   * @throws `PluginNotFoundError` if `pluginId` is unknown.
   *
   * @example
   * ```typescript
   * // Use defaults (recommended for most hosts)
   * const html = await engine.getPluginIndexHtml('flexipage', {});
   *
   * // Custom URLs (only if your routing differs from standard pattern)
   * const html = await engine.getPluginIndexHtml('flexipage', {
   *   platformAssetBaseUrl: '../../platform',
   *   pluginUiBaseUrl: '/ui/flexipage'
   * });
   * ```
   */
  async getPluginIndexHtml(
    pluginId: string,
    options: HtmlOptions = {}
  ): Promise<HttpAsset<string>> {
    this.requireKnownPlugin(pluginId);
    let html = await this.assetReader.readPluginIndexHtml(pluginId);

    // Default to relative URLs (proxy-safe)
    const platformUrl = options.platformAssetBaseUrl ?? '../../platform';
    const pluginUrl = options.pluginUiBaseUrl ?? '/ui/' + pluginId;

    html = rewriteDistPlaceholders(html, platformUrl);
    html = rewritePluginAssetUrls(html, pluginUrl);
    html = injectBootstrap(html, this.hostBridge.getBootstrapScript());
    return {
      contentType: 'text/html; charset=utf-8',
      body: html,
      cacheControl: 'no-cache',
    };
  }

  /**
   * A single plugin asset (JS, CSS, font, etc.) — bytes plus inferred
   * `Content-Type`. The asset is whatever the plugin's HTML asked
   * for; the consumer never normalizes it.
   *
   * @throws `PluginNotFoundError` or `AssetNotFoundError`.
   */
  async getPluginAsset(pluginId: string, asset: string): Promise<HttpAsset<Uint8Array>> {
    this.requireKnownPlugin(pluginId);
    const assetPath = 'assets/' + asset;
    const bytes = await this.assetReader.readPluginAsset(pluginId, assetPath);
    return {
      contentType: inferContentType(assetPath),
      body: bytes,
      cacheControl: 'public, max-age=3600, immutable',
    };
  }

  /** Platform CSS bundled by the framework. */
  async getDesignSystemCss(): Promise<HttpAsset<string>> {
    const css = await this.assetReader.readDesignSystemCss();
    return {
      contentType: 'text/css; charset=utf-8',
      body: css,
      cacheControl: 'public, max-age=3600',
    };
  }

  dispose(): void {
    // No need to manually clear error listeners — dispose() handles it
    this.framework.getErrorManager().dispose();
    this.framework.dispose();
  }

  // -- internal --------------------------------------------------------------

  private requireKnownPlugin(pluginId: string): void {
    const known = this.pluginManager
      .getAllVisualizerPlugins()
      .some((p) => p.metadata.id === pluginId);
    if (!known) {
      throw new PluginNotFoundError(pluginId);
    }
  }
}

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
