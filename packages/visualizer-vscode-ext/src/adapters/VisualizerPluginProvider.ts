/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  IVisualizerPluginProvider,
  IVisualizationPlugin,
} from 'salesforce-metadata-visualizer-core';
import { getAllVisualizers } from 'salesforce-metadata-plugins-visualizer';

/**
 * VS Code plugin provider for visualizer extension
 *
 * Provides visualizer plugin instances bundled with the VS Code extension.
 * For VS Code, plugins are statically bundled at build time.
 *
 * This implements IVisualizerPluginProvider - only provides visualizer plugins.
 * Previewer plugins are provided by the separate previewer extension.
 *
 * Responsibilities:
 * - Return visualizer plugin instances from the bundled plugins package
 * - Optionally filter by ID if requested
 *
 * Not responsible for:
 * - Validation (framework does this)
 * - Initialization (framework does this)
 * - Registration (framework does this)
 * - Error handling (framework does this)
 *
 * @see VISUALIZER_PREVIEWER_INTEGRATION_DESIGN.md for architecture details
 */
export class VisualizerPluginProvider implements IVisualizerPluginProvider {
  /**
   * Get all visualizer plugins bundled with the extension
   *
   * For VS Code, plugins are bundled with the extension at build time
   * via the salesforce-metadata-plugins-visualizer package.
   */
  getVisualizerPlugins(): IVisualizationPlugin[] {
    // VS Code specific: plugins are bundled with extension
    return getAllVisualizers();
  }

  /**
   * Get specific plugins by ID (optimization)
   *
   * Allows loading only specific plugins if needed.
   * Useful for testing or when only subset of plugins is enabled.
   *
   * @param ids Array of plugin IDs to load
   */
  getPluginsById(ids: string[]): IVisualizationPlugin[] {
    const allPlugins = getAllVisualizers();
    return allPlugins.filter((plugin: any) => ids.includes(plugin.metadata.id));
  }

  /**
   * Discover available plugins without instantiating them
   *
   * Returns lightweight metadata about available plugins.
   * Useful for showing plugin list in settings UI.
   */
  async discoverPlugins(): Promise<Array<{ id: string; name: string; version: string }>> {
    const plugins = getAllVisualizers();
    return plugins.map((plugin: any) => ({
      id: plugin.metadata.id,
      name: plugin.metadata.name,
      version: plugin.metadata.version,
    }));
  }
}
