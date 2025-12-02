/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { ValidationResult } from '../types/ValidationResult';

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
   * @returns Parsed data structure
   */
  parse(filePath: string): Promise<TData>;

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
   * Check if the metadata file or the dependent files are dirty
   *
   * Optional hook for the plugins to check if the filepath passed is dependent on
   * generating the visualizer and is dirty.
   *
   * @param filePath - File path of the file being updated
   * @returns boolean
   */
  getVizDependentFilePaths?(filePath: string): string[];
}
