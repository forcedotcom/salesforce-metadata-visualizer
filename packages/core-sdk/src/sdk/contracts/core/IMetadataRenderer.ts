/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { PluginContext } from '../types/PluginContext';
import { ExternalDependencies } from '../types/ExternalDependencies';

/**
 * Contract for rendering metadata visualizations
 *
 * Uses a hybrid approach:
 * - `render()` is required and returns complete HTML document
 * - `getExternalDependencies()` is optional and provides dependency metadata for framework optimization
 */
export interface IMetadataRenderer<TData> {
  /**
   * Render visualization as complete HTML (required)
   *
   * Plugin returns complete HTML document including:
   * - <head> with stylesheets, meta tags, etc.
   * - <body> with visualization content
   * - <script> tags for JavaScript
   * - All external dependencies (<script src="...">, <link href="...">)
   *
   * Framework will inject this HTML into platform shell (VS Code webview, browser, etc.)
   *
   * @param data - Parsed metadata data
   * @param context - Plugin context with file info, theme, config, etc.
   * @returns Complete HTML document as string
   */
  render(data: TData, context: PluginContext): Promise<string>;

  /**
   * Get external dependencies metadata (optional)
   *
   * If provided, framework can optimize dependencies:
   * - Deduplicate across plugins
   * - Add preconnects
   * - Optimize loading order
   * - Security auditing
   *
   * If not provided, framework can parse HTML to extract dependencies (slower).
   *
   * @returns External dependencies metadata
   */
  getExternalDependencies?(): ExternalDependencies;
}
