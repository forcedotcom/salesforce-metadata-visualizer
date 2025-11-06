/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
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
