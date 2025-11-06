/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

/**
 * Validation error
 */
export interface ValidationError {
  field: string;
  message: string;
  severity: 'error';
}
