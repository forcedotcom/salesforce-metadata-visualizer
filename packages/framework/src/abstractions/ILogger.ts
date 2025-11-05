/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Log levels
 **/
export enum LogLevel {
  Debug = 'debug',
  Info = 'info',
  Warn = 'warn',
  Error = 'error',
  Success = 'success',
}

/**
 * Platform-agnostic logger interface
 *
 * Different platforms implement this differently:
 * - VS Code: Uses OutputChannel
 * - Node.js: Uses console with colors
 * - Browser: Uses console API
 */
export interface ILogger {
  /**
   * Log debug message
   */
  debug(message: string, ...args: unknown[]): void;

  /**
   * Log info message
   */
  info(message: string, ...args: unknown[]): void;

  /**
   * Log warning message
   */
  warn(message: string, ...args: unknown[]): void;

  /**
   * Log error message
   */
  error(message: string, ...args: unknown[]): void;

  /**
   * Log success message
   */
  success(message: string, ...args: unknown[]): void;

  /**
   * Log with specific level
   */
  log(level: LogLevel, message: string, ...args: unknown[]): void;

  /**
   * Set minimum log level
   */
  setLevel(level: LogLevel): void;

  /**
   * Get current log level
   */
  getLevel(): LogLevel;

  /**
   * Create a child logger with prefix
   */
  createChild(prefix: string): ILogger;
}
