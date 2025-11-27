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
export interface PluginMetadata {
  /** Unique identifier (e.g., 'salesforce.object') */
  id: string;

  /** Display name */
  name: string;

  /** Version (semver) */
  version: string;

  /** Description */
  description?: string;

  /** Team/author */
  author: string;

  /** File patterns this plugin handles */
  filePatterns: string[];

  /** Icon for the visualizer */
  icon?: string;

  /** Tags for categorization */
  tags?: string[];

  /**
   * Priority for plugin selection when multiple plugins can handle the same file
   * Higher values = higher priority
   * Default: 0
   */
  priority?: number;
}
