/**
 * Copyright (c) 2026, Salesforce, Inc.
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
import { BundledPluginAssetReader } from './pluginAssets/BundledPluginAssetReader.js';
import { createCompositeFileSystem } from './internal/CompositeFileSystem.js';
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
 *   - Plugin assets are read via `BundledPluginAssetReader` — used by
 *     `getPluginIndexHtml` and `getPluginAsset`. The composite filesystem
 *     covers the framework's internal flow.
 */
export async function createWebVisualizationEngine(
  opts: WebAdapterOptions
): Promise<WebVisualizationEngine> {
  const bundledPluginsRoot = resolveBundledPluginsRoot();

  const composite = createCompositeFileSystem(opts.fileSystem, resolveBundledRoot());

  const platformContext: IPlatformContext = {
    fileSystem: composite,
    logger: new NoOpLogger(),
    telemetry: opts.telemetry ?? new NoOpTelemetry(),
    // Framework constructs `<reactBuildsBasePath>/<pluginId>/ui/index.html`
    // and reads through `fileSystem`. With the composite in place, those
    // reads land on the adapter's bundled assets without the host's IFS
    // ever seeing them.
    reactBuildsBasePath: bundledPluginsRoot,
    // Payload-only plugins are opt-in at the framework level. The web adapter
    // enables all of them by default; a host can narrow or disable them by
    // passing its own `payloadPlugins` (e.g. `[]` or `['flowintent']`).
    pluginSettings: { payloadPlugins: ['*'], ...opts.pluginSettings },
  };

  const pluginManager = new PluginManager(platformContext);
  await pluginManager.loadPlugins();

  const framework = new VisualizationEngine(platformContext, pluginManager);
  const pluginAssetReader = new BundledPluginAssetReader(resolveBundledRoot());

  return new WebVisualizationEngine({
    framework,
    pluginManager,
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
