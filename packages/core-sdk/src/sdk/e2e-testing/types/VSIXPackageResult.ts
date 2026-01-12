/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Result of VSIX packaging operation
 */
export interface VSIXPackageResult {
  /**
   * Whether packaging was successful
   */
  success: boolean;

  /**
   * Path to the generated VSIX file
   */
  vsixPath: string;

  /**
   * Size of the VSIX file in bytes
   */
  fileSize: number;

  /**
   * Packaging duration in milliseconds
   */
  duration: number;

  /**
   * Extension version
   */
  version: string;

  /**
   * List of plugins included in the package
   */
  includedPlugins: string[];

  /**
   * Error message if packaging failed
   */
  error?: string;

  /**
   * Packaging logs
   */
  logs: string[];
}
