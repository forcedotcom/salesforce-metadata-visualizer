/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Information about a running server
 */
export interface ServerInfo {
  /**
   * Server port
   */
  readonly port: number;

  /**
   * Base URL for the server
   */
  readonly url: string;

  /**
   * Process ID (if applicable)
   */
  readonly pid?: number;

  /**
   * Additional server-specific information
   */
  readonly [key: string]: any;
}
