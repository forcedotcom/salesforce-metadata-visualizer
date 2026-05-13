/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { createHash } from 'node:crypto';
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
import { compressHtml } from './internal/compression.js';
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
 *  - `visualize()` calls are serialized through an internal mutex. The
 *    framework's `ErrorManager` exposes a single-subscriber slot, so two
 *    parallel `visualize()` calls would trample each other's error
 *    capture. Queueing keeps this service correct under concurrent
 *    requests. (Plugin parses are tens of milliseconds; this is fine.)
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

  /** Promise chain that serializes `visualize()` calls. */
  private visualizeQueue: Promise<unknown> = Promise.resolve();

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
   */
  async visualizeFile(filePath: string): Promise<VisualizeOutcome> {
    return this.runSerialized(async () => {
      const errorManager = this.framework.getErrorManager();
      let captured: PluginError | null = null;
      errorManager.clearError();
      errorManager.setOnErrorReported((err) => {
        captured = err;
      });
      try {
        const result = await this.framework.visualize(filePath);
        return {
          result,
          error: result ? null : (captured ?? errorManager.getError()),
        };
      } finally {
        errorManager.setOnErrorReported(undefined);
      }
    });
  }

  /**
   * Get a fully self-contained HTML bundle with all assets inlined and
   * Brotli-compressed for ~70-75% size reduction.
   * Perfect for iframe rendering — zero additional HTTP requests needed.
   *
   * This method:
   *  1. Reads the plugin's index.html
   *  2. Inlines the platform CSS (@dist/ references)
   *  3. Inlines all <script src="..."> as <script>...</script>
   *  4. Inlines all <link rel="stylesheet"> as <style>...</style>
   *  5. Injects the host bridge bootstrap script
   *  6. Compresses with Brotli (300KB → ~75KB)
   *  7. Computes ETag (SHA-256 hash, first 16 hex chars)
   *
   * The result is a single Brotli-compressed payload (~75KB) that renders
   * immediately without additional requests. Ideal for one-time iframe loads.
   *
   * @param pluginId - Plugin identifier (e.g., 'flexipage', 'schema')
   * @returns HttpAsset with Brotli-compressed HTML bundle and ETag
   * @throws `PluginNotFoundError` if `pluginId` is unknown
   *
   * @example
   * ```typescript
   * // Host route: GET /visualizer/:pluginId
   * app.get('/visualizer/:pluginId', async (req, res) => {
   *   const bundle = await engine.getSelfContainedPluginHtml(req.params.pluginId);
   *
   *   // Check client's cached version
   *   if (req.headers['if-none-match'] === bundle.etag) {
   *     return res.status(304).end();
   *   }
   *
   *   res.type(bundle.contentType)
   *      .header('content-encoding', bundle.contentEncoding!)
   *      .header('etag', bundle.etag!)
   *      .send(bundle.body);
   * });
   * ```
   */
  async getSelfContainedPluginHtml(pluginId: string): Promise<HttpAsset<Buffer>> {
    this.requireKnownPlugin(pluginId);

    // Read the plugin's base HTML
    let html = await this.assetReader.readPluginIndexHtml(pluginId);

    // Read platform CSS for inlining
    const platformCss = await this.assetReader.readDesignSystemCss();

    // Inline all assets (platform CSS, plugin JS, plugin CSS)
    html = await inlineAssets(html, pluginId, this.assetReader, platformCss);

    // Inject the host bridge bootstrap script
    html = injectBootstrap(html, this.hostBridge.getBootstrapScript());

    // Compress the HTML with Brotli to reduce payload size by ~70-75%
    const compressed = compressHtml(html);

    // Compute ETag once (SHA-256 hash of compressed bundle, truncated to 16 hex chars)
    const etag = `"${createHash('sha256').update(compressed).digest('hex').substring(0, 16)}"`;

    const asset: HttpAsset<Buffer> = {
      contentType: 'text/html; charset=utf-8',
      body: compressed,
      cacheControl: 'no-cache',
      contentEncoding: 'br',
      etag,
    };
    return asset;
  }

  /**
   * Plugin's `index.html` ready to serve — bootstrap injected, `@dist/`
   * rewritten, plugin asset URLs rebased to absolute URLs under
   * `options.pluginUiBaseUrl`.
   *
   * @throws `PluginNotFoundError` if `pluginId` is unknown.
   */
  async getPluginIndexHtml(pluginId: string, options: HtmlOptions): Promise<HttpAsset<string>> {
    this.requireKnownPlugin(pluginId);
    let html = await this.assetReader.readPluginIndexHtml(pluginId);
    html = rewriteDistPlaceholders(html, options.platformAssetBaseUrl);
    html = rewritePluginAssetUrls(html, options.pluginUiBaseUrl);
    html = injectBootstrap(html, this.hostBridge.getBootstrapScript());
    return {
      contentType: 'text/html; charset=utf-8',
      body: html,
      cacheControl: 'no-cache',
    };
  }

  /**
   * A single plugin asset (JS, CSS, font, etc.) — bytes plus inferred
   * `Content-Type`. The relative path is whatever the plugin's HTML asked
   * for; the consumer never normalizes it.
   *
   * @throws `PluginNotFoundError` or `AssetNotFoundError`.
   */
  async getPluginAsset(pluginId: string, relativePath: string): Promise<HttpAsset<Uint8Array>> {
    this.requireKnownPlugin(pluginId);
    const bytes = await this.assetReader.readPluginAsset(pluginId, relativePath);
    return {
      contentType: inferContentType(relativePath),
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
    this.framework.getErrorManager().setOnErrorReported(undefined);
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

  private runSerialized<T>(task: () => Promise<T>): Promise<T> {
    const next = this.visualizeQueue.then(task, task);
    // Errors don't break the chain — the next call still runs.
    this.visualizeQueue = next.catch(() => undefined);
    return next;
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
