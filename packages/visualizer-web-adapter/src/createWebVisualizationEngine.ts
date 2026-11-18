/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as path from 'node:path';
import {
  type ILogger,
  LogLevel,
  type IPlatformContext,
  NoOpTelemetry,
} from '@salesforce/metadata-core-sdk';
import { PluginManager, VisualizationEngine } from '@salesforce/metadata-visualizer-core';
import { resolveBundledRoot } from './internal/bundledRoot.js';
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
  const bundledRoot = resolveBundledRoot();
  const bundledPluginsRoot = path.join(bundledRoot, 'plugins');
  const composite = createCompositeFileSystem(opts.fileSystem, bundledRoot);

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
 * framework: the host-true, project-independent set.
 *
 * Call forms:
 *   - `(engine)`: synchronous. Reads the engine's already-loaded plugins via
 *     `engine.getAllVisualizablePlugins()`. Nothing is loaded.
 *   - `(opts)`: asynchronous. Builds a temporary `PluginManager`, loads plugins
 *     on every call (each plugin's `initialize` runs), maps them, then disposes
 *     them in `finally`. Callers that need this repeatedly should cache the
 *     result or use the engine form.
 *
 * `opts.fileSystem` is used during plugin initialization. Read-only use is
 * sufficient.
 *
 * Limitation: `PluginManager` does not expose a list of plugins that failed
 * to load. Failures are silently skipped (a no-op logger is always used), so the
 * result may be a partial list.
 *
 * @param engineOrOpts - A built engine, or adapter options.
 * @returns Info for each enabled, successfully loaded plugin. Sync for an
 *   engine, a Promise for opts.
 * @throws If the argument is missing, if `opts.fileSystem` is missing (opts
 *   form; thrown synchronously, not a rejection), if the engine is disposed, or if plugin loading fails fatally.
 */
export function getAllVisualizablePlugins(engine: WebVisualizationEngine): PluginInfo[];
export function getAllVisualizablePlugins(opts: WebAdapterOptions): Promise<PluginInfo[]>;
export function getAllVisualizablePlugins(
  engineOrOpts: WebVisualizationEngine | WebAdapterOptions
): PluginInfo[] | Promise<PluginInfo[]> {
  if (!engineOrOpts) {
    throw new Error(
      'Either engine or web adapter options must be provided to find all visualizable plugins.'
    );
  }
  // case: engine provided. Delegate to it (sync, no loading). Structural check
  // (not instanceof): instanceof fails when the host and this package load
  // duplicate copies of the class (different class identity).
  if (typeof (engineOrOpts as WebVisualizationEngine).getAllVisualizablePlugins === 'function') {
    return (engineOrOpts as WebVisualizationEngine).getAllVisualizablePlugins();
  }
  const opts = engineOrOpts as WebAdapterOptions;
  // Guard against untyped callers passing `{}` (no file system). Checked here,
  // before the async work, so it throws synchronously like the other guards.
  if (!opts.fileSystem) {
    throw new Error('opts.fileSystem is required to find all visualizable plugins.');
  }
  return listPluginsFromOptions(opts);
}

async function listPluginsFromOptions(opts: WebAdapterOptions): Promise<PluginInfo[]> {
  const temporaryPluginManager = new PluginManager(buildPlatformContext(opts));
  try {
    await temporaryPluginManager.loadPlugins();
    return temporaryPluginManager
      .getAllVisualizerPlugins()
      .map((plugin) => toPluginInfo(plugin.metadata));
  } finally {
    // Unregister each plugin so its dispose() runs (the temporary manager has no public dispose).
    for (const plugin of temporaryPluginManager.getAllVisualizerPlugins()) {
      temporaryPluginManager.unregisterVisualizer(plugin.metadata.id);
    }
  }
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
