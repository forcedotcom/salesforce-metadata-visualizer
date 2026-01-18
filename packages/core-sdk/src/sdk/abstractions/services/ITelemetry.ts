/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

export type TelemetryProperties = Record<string, string>;
export type TelemetryMeasurements = Record<string, number>;

/**
 * Platform-agnostic telemetry interface.
 *
 * Telemetry is for structured, low-cardinality events and numeric measurements
 * (e.g., performance timings, success/failure rates).
 *
 * Implementations must be best-effort and MUST NOT throw.
 */
export interface ITelemetry {
  /**
   * Send a telemetry event.
   *
   * @param eventName Unique event identifier (e.g., 'plugin.loaded', 'visualization.rendered')
   * @param properties Low-cardinality string dimensions
   * @param measurements Numeric metrics
   */
  sendEvent(
    eventName: string,
    properties?: TelemetryProperties,
    measurements?: TelemetryMeasurements
  ): void;

  /**
   * Send an exception/error telemetry event.
   *
   * @param exceptionName Name/category of the exception
   * @param error Original error value
   * @param properties Optional context properties
   */
  sendException(exceptionName: string, error: unknown, properties?: TelemetryProperties): void;

  /**
   * Create a child telemetry instance with additional default properties.
   *
   * Useful for component/plugin-specific enrichment.
   */
  createChild(defaultProperties: TelemetryProperties): ITelemetry;

  /**
   * Whether telemetry is enabled (best-effort).
   */
  isTelemetryEnabled(): boolean;

  /**
   * Cleanup resources on shutdown.
   */
  dispose(): Promise<void>;
}

/**
 * No-op telemetry implementation for platforms that don't provide telemetry
 * or when telemetry is disabled.
 */
export class NoOpTelemetry implements ITelemetry {
  sendEvent(
    _eventName: string,
    _properties?: TelemetryProperties,
    _measurements?: TelemetryMeasurements
  ): void {
    // no-op
  }

  sendException(_exceptionName: string, _error: unknown, _properties?: TelemetryProperties): void {
    // no-op
  }

  createChild(_defaultProperties: TelemetryProperties): ITelemetry {
    return this;
  }

  isTelemetryEnabled(): boolean {
    return false;
  }

  async dispose(): Promise<void> {
    // no-op
  }
}
