/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IPreviewerPluginProvider, IPreviewPlugin } from 'salesforce-metadata-visualizer-core';
import { getAllPreviewers } from 'salesforce-metadata-plugins-previewer';

/**
 * VS Code plugin provider for previewer extension
 *
 * Provides previewer plugin instances bundled with the VS Code extension.
 * For VS Code, plugins are statically bundled at build time.
 *
 * This implements IPreviewerPluginProvider - only provides previewer plugins.
 * Visualizer plugins are provided by the separate visualizer extension.
 *
 * Responsibilities:
 * - Return previewer plugin instances from the bundled plugins package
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
export class PreviewerPluginProvider implements IPreviewerPluginProvider {
  /**
   * Get all previewer plugins bundled with the extension
   *
   * For VS Code, plugins are bundled with the extension at build time
   * via the salesforce-metadata-plugins-previewer package.
   */
  getPreviewerPlugins(): IPreviewPlugin[] {
    // VS Code specific: plugins are bundled with extension
    return getAllPreviewers();
  }

  /**
   * Get specific plugins by ID (optimization)
   *
   * Allows loading only specific plugins if needed.
   * Useful for testing or when only subset of plugins is enabled.
   *
   * @param ids Array of plugin IDs to load
   */
  getPluginsById(ids: string[]): IPreviewPlugin[] {
    const allPlugins = getAllPreviewers();
    return allPlugins.filter((plugin: any) => ids.includes(plugin.metadata.id));
  }

  /**
   * Discover available plugins without instantiating them
   *
   * Returns lightweight metadata about available plugins.
   * Useful for showing plugin list in settings UI.
   */
  async discoverPlugins(): Promise<Array<{ id: string; name: string; version: string }>> {
    const plugins = getAllPreviewers();
    return plugins.map((plugin: any) => ({
      id: plugin.metadata.id,
      name: plugin.metadata.name,
      version: plugin.metadata.version,
    }));
  }
}
