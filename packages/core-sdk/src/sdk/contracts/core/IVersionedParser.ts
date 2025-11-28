/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Optional interface for parsers that support version-specific parsing
 *
 * If a parser implements this interface, the framework will call
 * `parseWithVersion()` instead of `parse()` when a version is detected.
 *
 * This allows parsers to handle version-specific differences in metadata structure.
 */
export interface IVersionedParser<TData> {
  /**
   * Parse a metadata file with version-specific logic
   *
   * Called by the framework when a version is detected and the parser
   * implements this interface.
   *
   * @param filePath - Path to the metadata file
   * @param apiVersion - Detected API version (e.g., "58.0")
   * @returns Parsed data structure
   */
  parseWithVersion(filePath: string, apiVersion: string): Promise<TData>;
}
