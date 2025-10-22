/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import { IPluginProvider, IMetadataVisualizer } from 'salesforce-metadata-visualizer';
import { getAllPlugins } from 'salesforce-metadata-visualizer-plugins';

/**
 * VS Code plugin provider
 *
 * Provides plugin instances bundled with the VS Code extension.
 * For VS Code, plugins are statically bundled at build time.
 *
 * Responsibilities:
 * - Return plugin instances from the bundled plugins package
 * - Optionally filter by ID if requested
 *
 * Not responsible for:
 * - Validation (framework does this)
 * - Initialization (framework does this)
 * - Registration (framework does this)
 * - Error handling (framework does this)
 */
export class VSCodePluginProvider implements IPluginProvider {
  /**
   * Get all plugins bundled with the extension
   *
   * For VS Code, plugins are bundled with the extension at build time
   * via the salesforce-metadata-visualizer-plugins package.
   */
  getPlugins(): IMetadataVisualizer<any>[] {
    // VS Code specific: plugins are bundled with extension
    return getAllPlugins();
  }

  /**
   * Get specific plugins by ID (optimization)
   *
   * Allows loading only specific plugins if needed.
   * Useful for testing or when only subset of plugins is enabled.
   *
   * @param ids Array of plugin IDs to load
   */
  getPluginsById(ids: string[]): IMetadataVisualizer<any>[] {
    const allPlugins = getAllPlugins();
    return allPlugins.filter((plugin) => ids.includes(plugin.metadata.id));
  }

  /**
   * Discover available plugins without instantiating them
   *
   * Returns lightweight metadata about available plugins.
   * Useful for showing plugin list in settings UI.
   */
  async discoverPlugins(): Promise<Array<{ id: string; name: string; version: string }>> {
    const plugins = getAllPlugins();
    return plugins.map((plugin) => ({
      id: plugin.metadata.id,
      name: plugin.metadata.name,
      version: plugin.metadata.version,
    }));
  }
}
