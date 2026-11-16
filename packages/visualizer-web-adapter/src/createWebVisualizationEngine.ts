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
import { WebVisualizationEngine, toPluginInfo } from './WebVisualizationEngine.js';
import type { WebAdapterOptions } from './types/WebAdapterOptions.js';
import type { PluginInfo } from './types/PluginInfo.js';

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
  const platformContext = buildPlatformContext(opts);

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
 * Build the platform context shared by the engine and plugin discovery.
 * Wraps the host's `IFileSystem` in a composite that serves the adapter's
 * bundled plugin assets from Node fs.
 */
function buildPlatformContext(opts: WebAdapterOptions): IPlatformContext {
  const bundledPluginsRoot = resolveBundledPluginsRoot();
  const composite = createCompositeFileSystem(opts.fileSystem, resolveBundledRoot());

  return {
    fileSystem: composite,
    logger: new NoOpLogger(),
    telemetry: opts.telemetry ?? new NoOpTelemetry(),
    // Framework constructs `<reactBuildsBasePath>/<pluginId>/ui/index.html`
    // and reads through `fileSystem`. With the composite in place, those
    // reads land on the adapter's bundled assets without the host's IFS
    // ever seeing them.
    reactBuildsBasePath: bundledPluginsRoot,
  };
}

/**
 * List the enabled, successfully loaded plugins registered with the
 * framework: the host-true, project-independent set. No engine is built.
 *
 * Cost: when called with `opts`, plugins are loaded on every call (each
 * plugin's `initialize` runs), then disposed. Callers that need this
 * repeatedly should cache the result, or pass an existing `pluginManager`.
 *
 * `opts.fileSystem` is used during plugin initialization. Read-only use is
 * sufficient.
 *
 * Limitation: `PluginManager` does not expose a list of plugins that failed
 * to load. Failures are silently skipped (a no-op logger is always used), so the
 * result may be a partial list.
 *
 * Call forms: `(opts)` or `(pluginManager)`. A supplied manager is read as-is
 * and never disposed.
 *
 * @param optsOrManager - Adapter options (a temporary manager is built, used,
 *   and disposed), or an existing `PluginManager` to read from.
 * @returns Info for each enabled, successfully loaded plugin.
 * @throws If the argument is missing, if `opts.fileSystem` is missing, or if
 *   plugin loading fails fatally.
 */

export function getAllVisualizablePlugins(opts: WebAdapterOptions): Promise<PluginInfo[]>;
export function getAllVisualizablePlugins(pluginManager: PluginManager): Promise<PluginInfo[]>;
export async function getAllVisualizablePlugins(
  optsOrManager: WebAdapterOptions | PluginManager
): Promise<PluginInfo[]> {
  const convertToPluginInfos = (manager: PluginManager): PluginInfo[] =>
    manager.getAllVisualizerPlugins().map((plugin) => toPluginInfo(plugin.metadata));
  if (!optsOrManager) {
    throw new Error(
      'Either opts or pluginManager must be provided to find all visualizable plugins.'
    );
  }
  // case: plugin manager provided directly. Use it and skip plugin loading.
  if (optsOrManager instanceof PluginManager) {
    return convertToPluginInfos(optsOrManager);
  }

  // case: adapter options provided. Guard against untyped callers passing `{}` - i.e. an empty object for file system.
  if (!(optsOrManager as WebAdapterOptions).fileSystem) {
    throw new Error('opts.fileSystem is required to find all visualizable plugins.');
  }

  // case: adapter options provided, build a temporary manager to load plugins and convert to PluginInfo.
  const temporaryPluginManager = new PluginManager(
    buildPlatformContext(optsOrManager as WebAdapterOptions)
  );
  try {
    await temporaryPluginManager.loadPlugins();
    return convertToPluginInfos(temporaryPluginManager);
  } finally {
    // Unregister each plugin so its dispose() runs (the temporary manager has no public dispose).
    for (const plugin of temporaryPluginManager.getAllVisualizerPlugins()) {
      temporaryPluginManager.unregisterVisualizer(plugin.metadata.id);
    }
  }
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
