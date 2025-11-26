/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { PluginMetadata } from '../types/PluginMetadata';
import { IMetadataParser } from './IMetadataParser';
import { IMetadataRenderer } from './IMetadataRenderer';

/**
 * Webview message type for plugin message handling
 */
export interface WebviewMessage {
  command: string;
  payload?: any;
}

/**
 * Visualizer action configuration
 */
export interface VisualizerAction {
  id: string;
  label: string;
  icon?: string;
  command?: string;
}

/**
 * Visualization plugin contract
 *
 * This is the main interface that all visualization plugins must implement.
 * Plugins implement this interface directly - no base class needed.
 *
 * **Key Characteristics**:
 * - Must have a `renderer` property (required)
 * - Must have a `parser` property (required)
 * - Must implement `canHandle()` and `initialize()` lifecycle hooks
 * - Optional lifecycle hooks: `dispose()`, `handleMessage()`, `getActions()`
 *
 * **Examples**: Object ERD, Flow diagrams, Permission Set matrices
 */
export interface IVisualizationPlugin<TData = any> {
  /**
   * Plugin metadata
   */
  readonly metadata: PluginMetadata;

  /**
   * Parser for extracting structured data from metadata files
   */
  parser: IMetadataParser<TData>;

  /**
   * Renderer for generating visualization HTML
   */
  readonly renderer: IMetadataRenderer<TData>;

  /**
   * Check if this plugin can handle the given file path
   *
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
   * Plugin should store the context and initialize any dependencies.
   *
   * @param context - Platform context providing file system, logger, config, etc.
   *                  (Type provided by framework package)
   */
  initialize(context: any): Promise<void>;

  /**
   * Dispose plugin resources
   *
   * Called when the plugin is being unloaded or the extension is deactivating.
   * Plugin should clean up resources, timers, subscriptions, file watchers, etc.
   */
  dispose?(): void;

  /**
   * Handle messages from webview
   *
   * Called when the webview sends a custom message to the plugin.
   * Plugin can handle custom commands/messages from the visualization UI.
   *
   * @param message - Message from webview
   * @returns Response data (optional)
   */
  handleMessage?(message: WebviewMessage): Promise<any>;

  /**
   * Get actions to display for this visualization
   *
   * Actions are displayed in the visualization UI (e.g., header buttons).
   *
   * @returns Array of action configurations
   */
  getActions?(): VisualizerAction[];
}
