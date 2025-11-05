/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: BSD-3-Clause
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 */

import { Logger } from '../utils/logger';

/**
 * Contract for parsing metadata files
 */

export interface IMetadataParser<TData> {
  readonly logger: Logger;

  /**
   * Parse a single metadata file
   */
  parse(filePath: string): Promise<TData>;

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
