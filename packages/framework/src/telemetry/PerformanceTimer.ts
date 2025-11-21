/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * High-Resolution Performance Timer
 *
 * Utility for measuring execution time with high precision using Node.js hrtime.
 * Provides millisecond-precision timing for performance telemetry.
 *
 * Use cases:
 * - Measure plugin load times
 * - Track visualization parsing duration
 * - Monitor command execution time
 * - Measure any operation requiring precise timing
 *
 * @example Basic usage
 * ```typescript
 * const timer = new PerformanceTimer('operation_name');
 *
 * // ... perform operation ...
 *
 * const durationMs = timer.stop();
 * console.log(`Operation took ${durationMs.toFixed(2)}ms`);
 * ```
 *
 * @example With telemetry
 * ```typescript
 * const timer = new PerformanceTimer('plugin_load');
 * await plugin.initialize();
 * const loadTime = timer.stop();
 *
 * telemetryProvider.sendEvent('plugin.loaded', {
 *   pluginId: plugin.id
 * }, {
 *   loadTime: loadTime
 * });
 * ```
 */
export class PerformanceTimer {
  private startTime: [number, number];
  private endTime?: [number, number];
  private name: string;

  /**
   * Create and start a new performance timer
   *
   * @param name - Optional name for the timer (for debugging)
   */
  constructor(name: string = 'timer') {
    this.name = name;
    this.startTime = process.hrtime();
  }

  /**
   * Stop the timer and return elapsed time in milliseconds
   *
   * Can be called multiple times - always returns time since start.
   * Uses high-resolution time for precision.
   *
   * @returns Elapsed time in milliseconds (with decimal precision)
   */
  public stop(): number {
    this.endTime = process.hrtime(this.startTime);
    // Convert [seconds, nanoseconds] to milliseconds
    return this.endTime[0] * 1000 + this.endTime[1] / 1000000;
  }

  /**
   * Get elapsed time without stopping the timer
   *
   * Useful for intermediate measurements while timer is still running.
   *
   * @returns Elapsed time in milliseconds since start
   */
  public elapsed(): number {
    const currentTime = process.hrtime(this.startTime);
    return currentTime[0] * 1000 + currentTime[1] / 1000000;
  }

  /**
   * Get the timer name
   *
   * @returns Timer name for debugging
   */
  public getName(): string {
    return this.name;
  }

  /**
   * Reset the timer (restart from zero)
   */
  public reset(): void {
    this.startTime = process.hrtime();
    this.endTime = undefined;
  }
}
