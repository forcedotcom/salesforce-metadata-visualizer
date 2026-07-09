/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { MetadataPluginInfo } from '../types/MetadataPluginInfo.js';
import { IMetadataParser } from './IMetadataParser.js';
import { IPlatformContext } from '../../abstractions/core/IPlatformContext.js';

/**
 * Visualization plugin contract
 *
 * This is the main interface that all visualization plugins must implement.
 * Plugins implement this interface directly - no base class needed.
 *
 * **Key Characteristics**:
 * - Must implement `getMetadataPluginInfo()` hook to provide metadata
 * - Must have a `parser` property (required)
 * - Must implement `canHandle()` and `initialize()` lifecycle hooks
 * - Optional lifecycle hooks: `dispose()`, `getActions()`
 * - Framework auto detects renderer react plugins implementation by checking for ui/ directory
 *
 * **Examples**: Object ERD, Flow diagrams, Permission Set matrices
 */
export interface IVisualizationPlugin<TData = unknown> {
  /**
   * Get plugin metadata information.
   *
   * This is a mandatory hook that plugins must implement.
   * Framework calls this during plugin registration to get plugin metadata.
   * Framework then validates the returned metadata information and log it.
   *
   * @returns MetadataPluginInfo object with all metadata fields including id
   */
  getMetadataPluginInfo(): MetadataPluginInfo;

  /**
   * Parser for extracting structured data from metadata files
   */
  parser: IMetadataParser<TData>;

  /**
   * Check if this plugin can handle the given file path
   * Called by the framework to determine which plugin should handle a file.
   *
   * @param filePath - Path to the metadata file
   * @returns true if this plugin can handle the file
   */
  canHandle(filePath: string): boolean;

  /**
   * Initialize plugin with platform context
   *
   * Called once when the plugin is first loaded by the framework.
   * Plugin should setup logger and initialize any visualizer specific dependencies.
   *
   * @param context - Platform context providing file system, logger, etc.
   */
  initialize(context: IPlatformContext): Promise<void>;

  /**
   * Dispose plugin resources
   *
   * Called when the plugin is being unloaded or the extension is deactivating.
   * Plugin should clean up resources, timers, subscriptions, file watchers, etc.
   */
  dispose?(): void;
}
