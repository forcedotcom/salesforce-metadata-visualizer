/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Configuration for starting a runtime server
 */
export interface RuntimeConfig {
  /**
   * Port to use for the server (optional - runtime may choose a port)
   */
  port?: number;

  /**
   * Timeout for server startup (milliseconds)
   */
  timeout?: number;

  /**
   * Additional runtime-specific configuration
   */
  [key: string]: any;
}
