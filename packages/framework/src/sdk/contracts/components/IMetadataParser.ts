/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import { Logger } from '../../utils/logger';
import { ValidationResult } from '../types/parser';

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
