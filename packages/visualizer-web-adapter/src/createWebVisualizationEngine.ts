/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type ILogger,
  LogLevel,
  type IPlatformContext,
  NoOpTelemetry,
} from '@salesforce/metadata-core-sdk';
import { PluginManager, VisualizationEngine } from '@salesforce/metadata-visualizer-core';
import { BrowserIframeHostBridge } from './bridge/BrowserIframeHostBridge.js';
import { BundledPluginAssetReader } from './pluginAssets/BundledPluginAssetReader.js';
import { CompositeFileSystem } from './internal/CompositeFileSystem.js';
import { WebVisualizationEngine } from './WebVisualizationEngine.js';
import type { WebAdapterOptions } from './types/WebAdapterOptions.js';

/**
 * Build a fully-initialized `WebVisualizationEngine`. This is the only
 * public construction path — `WebVisualizationEngine`'s own constructor
 * is internal so we can ensure plugin loading completes before the engine
 * is handed to the consumer.
 *
 * Wiring details (host-invisible):
 *   - The host's `IFileSystem` is wrapped in a `CompositeFileSystem` that
 *     routes paths under the adapter's bundled-plugins root to a Node fs
 *     reader, and everything else to the host. This lets the framework's
 *     existing `visualize(filePath)` HTML render reach plugin index.html
 *     without ever asking the host's filesystem for paths the host
 *     doesn't know about.
 *   - The adapter's primary plugin-asset path is `IPluginAssetReader`
 *     (BundledPluginAssetReader by default) — used by `getPluginIndexHtml`
 *     and `getPluginAsset`. Production consumers go through that path;
 *     the composite filesystem covers the framework's internal flow.
 */
export async function createWebVisualizationEngine(
  opts: WebAdapterOptions
): Promise<WebVisualizationEngine> {
  const bundledPluginsRoot = resolveBundledPluginsRoot();

  const composite = new CompositeFileSystem(opts.fileSystem, resolveBundledRoot());

  const platformContext: IPlatformContext = {
    fileSystem: composite,
    logger: opts.logger ?? new NoOpLogger(),
    telemetry: opts.telemetry ?? new NoOpTelemetry(),
    pluginSettings: opts.pluginSettings,
    // Framework constructs `<reactBuildsBasePath>/<pluginId>/ui/index.html`
    // and reads through `fileSystem`. With the composite in place, those
    // reads land on the adapter's bundled assets without the host's IFS
    // ever seeing them.
    reactBuildsBasePath: bundledPluginsRoot,
  };

  const pluginManager = new PluginManager(platformContext);
  await pluginManager.loadPlugins();

  const framework = new VisualizationEngine(platformContext, pluginManager);
  const pluginAssetReader =
    opts.pluginAssetReader ?? new BundledPluginAssetReader(resolveBundledRoot());
  const hostBridge = opts.hostBridge ?? new BrowserIframeHostBridge();

  return new WebVisualizationEngine({
    framework,
    pluginManager,
    hostBridge,
    pluginAssetReader,
  });
}

/**
 * Resolve the adapter's own `dist/` directory at runtime. After the build
 * step, this is `<package>/dist/`, which contains `plugins/...` and
 * `design-system/platform.css`.
 */
function resolveBundledRoot(): string {
  return path.dirname(fileURLToPath(import.meta.url));
}

/** Resolve the bundled plugins root (`<dist>/plugins`). */
function resolveBundledPluginsRoot(): string {
  return path.join(resolveBundledRoot(), 'plugins');
}

/**
 * Default no-op `ILogger` for when the consumer doesn't supply one. Kept
 * inline rather than re-exported from the package surface — consumers
 * either provide their own logger or get silence.
 */
class NoOpLogger implements ILogger {
  private level: LogLevel = LogLevel.Info;
  debug(): void {}
  info(): void {}
  warn(): void {}
  error(): void {}
  success(): void {}
  log(): void {}
  setLevel(level: LogLevel): void {
    this.level = level;
  }
  getLevel(): LogLevel {
    return this.level;
  }
  createChild(): ILogger {
    return this;
  }
}
