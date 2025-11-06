/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IPlatformContext } from '../../../abstractions';
import { IMetadataParser } from '../components/IMetadataParser';
import { PluginMetadata, WebviewMessage } from '../types/core';
import { VisualizerAction } from '../types/renderer';

/**
 * Base contract with common functionality for all plugins
 *
 * This interface defines the common contract that all metadata plugins
 * (visualization and preview) must implement. It provides the foundation
 * for plugin functionality including parsing, lifecycle management, and
 * basic capabilities.
 */
export interface IMetadataPluginBase<TData = any> {
  /**
   * Plugin metadata information
   */
  readonly metadata: PluginMetadata;

  /**
   * Parser for the metadata type
   */
  readonly parser: IMetadataParser<TData>;

  /**
   * Check if this plugin can handle the given file path
   *
   * @param filePath - Path to the file to check
   * @returns true if this plugin can handle the file
   */
  canHandle(filePath: string): boolean;

  /**
   * Lifecycle: Initialize the plugin with platform context
   *
   * The platform context provides access to file system, logging, config, and UI
   * in a platform-agnostic way.
   *
   * @param context - Platform context for accessing platform services
   */
  initialize?(context: IPlatformContext): Promise<void>;

  /**
   * Lifecycle: Dispose resources
   *
   * Called when the plugin is being unloaded or the extension is deactivating.
   * Plugins should clean up any resources, timers, or subscriptions here.
   */
  dispose?(): void;

  /**
   * Optional: Handle custom messages from webview
   *
   * Allows plugins to handle custom commands/messages from the webview UI.
   *
   * @param message - Message from webview
   * @returns Response to send back to webview (optional)
   */
  handleMessage?(message: WebviewMessage): Promise<any>;

  /**
   * Optional: Get available actions for this metadata type
   *
   * Returns actions that can be performed on the visualization or preview.
   * Actions are displayed in the UI (e.g., toolbar, context menu).
   *
   * @returns Array of actions available for this plugin
   */
  getActions?(): VisualizerAction[];
}
