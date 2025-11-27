/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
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

  /**
   * Check if the metadata file or the dependent files are dirty
   */
  checkDirty?(filePath: string): boolean;
}
