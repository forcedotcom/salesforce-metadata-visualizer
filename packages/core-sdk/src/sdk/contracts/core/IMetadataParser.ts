/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { ValidationResult } from '../types/ValidationResult';
import { IPlatformContext } from '../../../abstractions/core/IPlatformContext';

/**
 * Contract for parsing metadata files
 *
 * Parsers extract structured data from metadata files (XML, JSON, etc.)
 * and optionally validate the parsed data.
 */
export interface IMetadataParser<TData> {
  /**
   * Parse a single metadata file
   *
   * @param filePath - Path to the metadata file
   * @param platformContext - Platform context providing file system, logger, etc.
   * @returns Parsed data structure
   */
  parse(filePath: string, platformContext: IPlatformContext): Promise<TData>;

  /**
   * Validate the parsed data
   *
   * Optional hook for validating parsed data. If validation errors are found,
   * the framework will stop processing and show the error.
   *
   * @param data - Parsed data to validate
   * @returns Validation result with errors and warnings
   */
  validate?(data: TData): ValidationResult;

  /**
   * Get visualization-dependent file paths
   *
   * Optional hook that returns additional file paths whose changes should trigger
   * re-visualization of the target file. Useful for plugins that generate
   * visualizations from multiple related files (e.g., metadata XML + associated files).
   *
   * When any of these dependent files are modified or marked dirty, the visualization
   * engine will detect it and can refresh the visualization accordingly.
   *
   * @param filePath - Path to the primary metadata file being visualized
   * @returns Array of absolute file paths that this visualization depends on (empty array if none)
   */
  getVizDependentFilePaths?(filePath: string): string[];
}
