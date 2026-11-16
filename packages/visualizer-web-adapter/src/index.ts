/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * @salesforce/metadata-visualizer-web — Public API.
 *
 * Web/HTTP SDK for the Salesforce Metadata Visualizer framework. Lets any
 * HTTP-style host (custom web services, browser applications, demo pages)
 * plug a host-supplied IFileSystem into the framework and serve plugin
 * visualizations to a browser without seeing plugin internals.
 */

// Factory + engine.
export {
  createWebVisualizationEngine,
  getAllVisualizablePlugins,
} from './createWebVisualizationEngine.js';
export { WebVisualizationEngine } from './WebVisualizationEngine.js';

// Public types.
export type { HttpAsset } from './types/HttpAsset.js';
export type { PluginInfo } from './types/PluginInfo.js';
export type { PluginDataUpdateMessage } from './types/PluginDataUpdateMessage.js';
export type { VisualizeOutcome } from './types/VisualizeOutcome.js';
export type { WebAdapterOptions } from './types/WebAdapterOptions.js';

// Bundle options + design-system theme catalog (re-exported from core-sdk for convenience).
export type { VisualizeMetadataOptions } from './WebVisualizationEngine.js';
export {
  DESIGN_SYSTEM_THEMES,
  isDesignSystemTheme,
} from '@salesforce/metadata-core-sdk/design-system';
export type { DesignSystemTheme } from '@salesforce/metadata-core-sdk/design-system';
