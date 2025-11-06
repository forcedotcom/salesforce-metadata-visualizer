/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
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
