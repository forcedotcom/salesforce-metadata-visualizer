/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * @salesforce/metadata-visualizer-web-adapter — Public API.
 *
 * Browser-host platform adapter for the Salesforce Metadata Visualizer
 * framework. Lets any HTTP-style host (AppStudio, custom services, demo
 * pages) plug a host-supplied IFileSystem into the framework and serve
 * plugin visualizations to a browser without seeing plugin internals.
 */

// Factory + engine.
export { createWebVisualizationEngine } from './createWebVisualizationEngine.js';
export { WebVisualizationEngine } from './WebVisualizationEngine.js';

// Public types.
export type { HtmlOptions } from './types/HtmlOptions.js';
export type { HttpAsset } from './types/HttpAsset.js';
export type { PluginInfo } from './types/PluginInfo.js';
export type { VisualizeOutcome } from './types/VisualizeOutcome.js';
export type { WebAdapterOptions } from './types/WebAdapterOptions.js';

// Host bridge — interface + default impl.
export type { IHostBridge } from './bridge/IHostBridge.js';
export { BrowserIframeHostBridge } from './bridge/BrowserIframeHostBridge.js';

// Plugin asset reader — re-exported interface from core-sdk + adapter's default.
export type { IPluginAssetReader } from '@salesforce/metadata-core-sdk';
export { BundledPluginAssetReader } from './pluginAssets/BundledPluginAssetReader.js';

// Errors.
export { AssetNotFoundError, PluginNotFoundError, UnknownFileTypeError } from './errors/index.js';
