/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Logger utility for plugins
 *
 * Simple console-based logger. Plugins can use this for basic logging,
 * or use the platform logger provided through IPlatformContext.initialize().
 **/

export class Logger {
  constructor(private prefix: string) {}

  /**
   * Log info message
   */
  info(message: string, ...args: unknown[]): void {
    console.log(`[${this.prefix}] ℹ️ ${message}`, ...args);
  }

  /**
   * Log warning message
   */
  warn(message: string, ...args: unknown[]): void {
    console.warn(`[${this.prefix}] ⚠️ ${message}`, ...args);
  }

  /**
   * Log error message
   */
  error(message: string, ...args: unknown[]): void {
    console.error(`[${this.prefix}] ❌ ${message}`, ...args);
  }

  /**
   * Log debug message
   */
  debug(message: string, ...args: unknown[]): void {
    console.debug(`[${this.prefix}] 🔍 ${message}`, ...args);
  }

  /**
   * Log success message
   */
  success(message: string, ...args: unknown[]): void {
    console.log(`[${this.prefix}] ✅ ${message}`, ...args);
  }

  /**
   * Create a child logger with extended prefix
   */
  child(suffix: string): Logger {
    return new Logger(`${this.prefix}:${suffix}`);
  }
}
