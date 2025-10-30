/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import { IMetadataVisualizer } from '../sdk/contracts/IMetadataVisualizer';

/**
 * Platform-specific plugin provider interface
 *
 * Each platform implements this interface to provide plugin discovery and lazy loading capabilities.
 * The framework is responsible for validation, initialization, registration, and lifecycle management.
 * The platform is only responsible for knowing WHERE plugins come from and HOW to load them.
 *
 * @example VS Code with Lazy Loading
 * ```typescript
 * class VSCodePluginProvider implements IPluginProvider {
 *   async discoverPlugins() {
 *     return getAllPluginEntries(); // Fast metadata only
 *   }
 *
 *   async loadPlugin(id: string) {
 *     return await dynamicImport(id); // Load on demand
 *   }
 * }
 * ```
 */
/**
 * Plugin metadata for discovery without loading
 */
export interface PluginMetadataInfo {
  id: string;
  name: string;
  version: string;
  description?: string;
  author?: string;
  filePatterns: string[];
  icon?: string;
  tags?: string[];
  priority?: number;
}

export interface IPluginProvider {
  /**
   * Discover available plugins without instantiating them
   *
   * Returns lightweight metadata about available plugins without loading them.
   * Use loadPlugin() to load specific plugins when needed.
   *
   * Useful for:
   * - Fast extension startup (no plugin loading)
   * - Showing available plugins in UI
   * - Checking plugin versions before loading
   * - Implementing lazy loading strategies
   * - File pattern matching without loading
   *
   * @returns Promise resolving to array of plugin metadata
   */
  discoverPlugins(): Promise<PluginMetadataInfo[]>;

  /**
   * Load a specific plugin by ID (lazy loading)
   *
   * Loads and returns a plugin instance on demand.
   * This enables lazy loading where plugins are only loaded when needed.
   *
   * @param id - Plugin ID to load
   * @returns Promise resolving to plugin instance, or undefined if not found
   */
  loadPlugin(id: string): Promise<IMetadataVisualizer<any> | undefined>;

  /**
   * Load multiple plugins by ID (lazy loading)
   *
   * Loads and returns multiple plugin instances on demand.
   * More efficient than calling loadPlugin() multiple times.
   *
   * @param ids - Array of plugin IDs to load
   * @returns Promise resolving to array of plugin instances (may be fewer than requested if some fail)
   */
  loadPlugins(ids: string[]): Promise<IMetadataVisualizer<any>[]>;

  /**
   * Check if a plugin can handle a file without loading it
   *
   * Uses plugin metadata to determine file support without instantiating plugins.
   * This is much faster than loading plugins and calling canHandle().
   *
   * @param filePath - File path to check
   * @returns Promise resolving to array of plugin IDs that can handle the file
   */
  findPluginsForFile(filePath: string): Promise<string[]>;
}
