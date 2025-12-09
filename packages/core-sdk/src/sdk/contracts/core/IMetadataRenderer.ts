/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { RenderingResult } from '../types/RenderingResult';

/**
 * Contract for rendering metadata visualizations
 *
 * Plugins return RenderingResult describing how to render the visualization.
 * Framework processes RenderingResult to generate platform-specific HTML.
 *
 * **Simplified Responsibility**:
 * - Plugin receives data and filePath (framework already has these)
 * - Plugin returns minimal RenderingResult (just type)
 * - Framework derives pluginId from plugin.metadata.id
 * - Framework always uses its own data and context when generating HTML
 * - Framework handles path resolution, HTML generation, asset conversion
 *
 * @example React rendering
 * ```typescript
 * async render(data: MyData, filePath: string): Promise<RenderingResult> {
 *   return {
 *     type: 'react'
 *   };
 * }
 * ```
 */
export interface IMetadataRenderer<TData> {
  /**
   * Render visualization
   *
   * Simple, focused responsibility:
   * - Receives parsed data and file path (framework provides these)
   * - Returns minimal RenderingResult (just type)
   * - Framework derives pluginId from plugin.metadata.id
   * - Framework always uses its own data and context when generating HTML
   * - No path resolution, no HTML generation (framework handles it)
   *
   * Framework processes RenderingResult to:
   * - Derive pluginId from plugin.metadata.id (extracts directory name if needed)
   * - Always use framework's own data and context (never from renderer)
   * - Resolve React build paths (for 'react' type)
   * - Generate HTML using HtmlVizGenerator (framework provides data and context)
   * - Convert asset paths to platform-specific URIs
   *
   * @param data - Parsed metadata data (from parser)
   * @param filePath - Path to the file being rendered
   * @returns RenderingResult describing visualization
   */
  render(data: TData, filePath: string): Promise<RenderingResult>;
}
