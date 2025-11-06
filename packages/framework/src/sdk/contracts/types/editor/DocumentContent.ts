/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Represents a document to be edited
 */
export interface DocumentContent {
  /**
   * Full path to the file
   */
  filePath: string;

  /**
   * Raw content of the file
   */
  content: string;

  /**
   * File encoding (default: utf-8)
   */
  encoding?: string;

  /**
   * Line ending style (LF, CRLF, CR)
   */
  lineEnding?: 'LF' | 'CRLF' | 'CR';

  /**
   * Additional document metadata
   */
  [key: string]: any;
}
