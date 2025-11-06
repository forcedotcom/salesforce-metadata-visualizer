/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IPreviewPlugin } from '../../sdk/contracts/core/IPreviewPlugin';

/**
 * Plugin provider for previewer extension
 *
 * Provides previewer plugin instances to the framework.
 * Used by the previewer extension to provide its bundled plugins.
 *
 * Responsibilities:
 * - Return previewer plugin instances from bundled package
 * - Optionally filter by ID if requested
 * - Optionally discover plugins without instantiating
 *
 * Not responsible for:
 * - Validation (framework does this)
 * - Initialization (framework does this)
 * - Registration (framework does this)
 * - Error handling (framework does this)
 */
export interface IPreviewerPluginProvider {
  /**
   * Get all available previewer plugin instances
   *
   * Framework responsibilities:
   * - Validate plugin structure
   * - Check if plugins are enabled in config
   * - Initialize plugins with platform context
   * - Register plugins in PluginManager
   * - Handle errors during loading
   * - Manage plugin lifecycle
   *
   * @returns Array of previewer plugin instances
   */
  getPreviewerPlugins(): IPreviewPlugin[];

  /**
   * Get specific plugins by ID (optional optimization)
   *
   * Allows platforms to optimize loading when only specific plugins are needed.
   * If not implemented, framework will call getPreviewerPlugins() and filter.
   *
   * @param ids - Array of plugin IDs to load
   * @returns Array of previewer plugin instances matching the IDs
   */
  getPluginsById?(ids: string[]): IPreviewPlugin[];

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
