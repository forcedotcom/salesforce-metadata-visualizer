/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

/**
 * Contract for parsing metadata files
 */

export interface IMetadataParser<TData> {
  /**
   * Parse a single metadata file
   */
  parse(filePath: string): Promise<TData>;

  /**
   * Parse multiple files (for workspace-wide context)
   */
  parseMultiple?(filePaths: string[]): Promise<TData[]>;

  /**
   * Validate the parsed data
   */
  validate?(data: TData): ValidationResult;
}

/**
 * Result of validation
 */
export interface ValidationResult {
  valid: boolean;
  errors?: ValidationError[];
  warnings?: ValidationWarning[];
}

/**
 * Validation error
 */
export interface ValidationError {
  field: string;
  message: string;
  severity: 'error';
}

/**
 * Validation warning
 */
export interface ValidationWarning {
  field: string;
  message: string;
  severity: 'warning';
}
