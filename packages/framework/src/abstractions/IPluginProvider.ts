/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import { IMetadataVisualizer } from '../sdk/contracts/IMetadataVisualizer';

/**
 * Platform-specific plugin provider interface
 *
 * Each platform implements this interface to provide plugin instances to the framework.
 * The framework is responsible for validation, initialization, registration, and lifecycle management.
 * The platform is only responsible for knowing WHERE plugins come from.
 *
 * @example VS Code
 * ```typescript
 * class VSCodePluginProvider implements IPluginProvider {
 *   getPlugins() {
 *     return getAllPlugins(); // Bundled with extension
 *   }
 * }
 * ```
 */
export interface IPluginProvider {
  /**
   * Get all available plugin instances
   *
   * Platform responsibilities:
   * - Know WHERE plugins come from (bundled, file system, CDN, registry, etc.)
   * - Instantiate plugin objects
   * - Return array of plugin instances
   *
   * Framework responsibilities (NOT platform):
   * - Validate plugin structure
   * - Check if plugins are enabled in config
   * - Initialize plugins with platform context
   * - Register plugins in PluginManager
   * - Handle errors during loading
   * - Manage plugin lifecycle
   *
   * @returns Array of plugin instances
   */
  getPlugins(): IMetadataVisualizer<any>[];

  /**
   * Get specific plugins by ID (optional optimization)
   *
   * Allows platforms to optimize loading when only specific plugins are needed.
   * If not implemented, framework will call getPlugins() and filter.
   *
   * @param ids - Array of plugin IDs to load
   * @returns Array of plugin instances matching the IDs
   */
  getPluginsById?(ids: string[]): IMetadataVisualizer<any>[];

  /**
   * Discover available plugins without instantiating them (optional)
   *
   * Useful for:
   * - Showing available plugins in UI
   * - Checking plugin versions before loading
   * - Implementing lazy loading strategies
   *
   * @returns Array of plugin metadata
   */
  discoverPlugins?(): Promise<Array<{ id: string; name: string; version: string }>>;
}
