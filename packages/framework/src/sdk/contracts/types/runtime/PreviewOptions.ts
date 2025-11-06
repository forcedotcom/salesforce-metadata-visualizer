/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Options for generating preview URLs
 */
export interface PreviewOptions {
  /**
   * Mock data to use for preview
   */
  mockData?: any;

  /**
   * Query parameters to add to the URL
   */
  queryParams?: Record<string, string>;

  /**
   * Additional preview-specific options
   */
  [key: string]: any;
}
