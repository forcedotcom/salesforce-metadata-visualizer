/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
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
