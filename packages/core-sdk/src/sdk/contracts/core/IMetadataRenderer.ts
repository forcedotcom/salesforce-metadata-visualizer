/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IPlatformContext } from '../../../abstractions/core/IPlatformContext';

/**
 * Contract for rendering metadata visualizations
 *
 * Plugins return complete HTML documents including all dependencies.
 * Framework injects HTML into platform shell (VS Code webview, browser, etc.)
 */
export interface IMetadataRenderer<TData> {
  /**
   * Render visualization as complete HTML (required)
   *
   * Plugin returns complete HTML document including:
   * - <head> with stylesheets, meta tags, preconnects, etc.
   * - <body> with visualization content
   * - <script> tags for JavaScript
   * - All external dependencies (<script src="...">, <link href="...">)
   *
   * Framework will inject this HTML into platform shell (VS Code webview, browser, etc.)
   *
   * @param data - Parsed metadata data
   * @param filePath - Path to the file being rendered
   * @param platformContext - Platform context providing file system, logger, etc.
   * @returns Complete HTML document as string
   */
  render(data: TData, filePath: string, platformContext: IPlatformContext): Promise<string>;
}
