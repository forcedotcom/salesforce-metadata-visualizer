/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Plugin metadata information
 *
 * Contains identifying and descriptive information about a plugin.
 */
export interface MetadataPluginInfo {
  /**
   * Unique identifier for the plugin.
   * Must match the plugin folder name (e.g., 'object' for plugins/object/, 'flow' for plugins/flow/).
   */
  id: string;

  /** Display name */
  name: string;

  /** Description */
  description?: string;

  /** Team/author */
  author: string;

  /** File patterns this plugin handles */
  filePatterns: string[];

  /**
   * Priority for plugin selection when multiple plugins can handle the same file
   * Higher values = higher priority
   * Default: 0
   */
  priority?: number;
}
