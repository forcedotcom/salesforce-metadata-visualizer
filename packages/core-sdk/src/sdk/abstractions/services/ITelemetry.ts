/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

export type TelemetryProperties = Record<string, string>;
export type TelemetryMeasurements = Record<string, number>;

/**
 * Represents a unit of work for telemetry tracking.
 * Spans automatically track duration from creation to end().
 *
 * Usage:
 * ```typescript
 * const span = telemetry.startSpan('visualization');
 * try {
 *   span.setAttribute('pluginId', 'object');
 *   // ... do work ...
 *   span.end(); // Records success with duration
 * } catch (error) {
 *   span.recordError(error);
 *   span.end(); // Records error with duration
 *   throw error;
 * }
 * ```
 *
 * Or use the helper for automatic cleanup:
 * ```typescript
 * await telemetry.withSpan('visualization', async (span) => {
 *   span.setAttribute('pluginId', 'object');
 *   // ... do work - span.end() called automatically ...
 * });
 * ```
 */
export interface ITelemetrySpan {
  /**
   * Set an attribute on the span.
   * Can be called multiple times before end().
   *
   * @param key Attribute name
   * @param value Attribute value (will be converted to string)
   */
  setAttribute(key: string, value: string | number | boolean): void;

  /**
   * Record an error that occurred during this span.
   * Sets the span status to error and captures error details.
   *
   * @param error The error that occurred
   */
  recordError(error: Error | unknown): void;

  /**
   * End the span and send telemetry.
   * Must be called to record the span - unclosed spans are not sent.
   * Calling end() multiple times has no effect after the first call.
   */
  end(): void;
}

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
   * Start a new telemetry span for tracking a unit of work.
   *
   * The span automatically tracks duration from creation to end().
   * Always call span.end() when the work is complete.
   *
   * @param name Span name (e.g., 'visualization', 'plugin.load')
   * @param properties Initial properties to include
   * @returns A span that must be ended with end()
   */
  startSpan(name: string, properties?: TelemetryProperties): ITelemetrySpan;

  /**
   * Execute a function within a span, automatically handling end() and errors.
   *
   * This is the preferred way to use spans as it guarantees proper cleanup.
   *
   * @param name Span name
   * @param fn Function to execute - receives the span for adding attributes
   * @param properties Initial properties
   * @returns The result of the function
   */
  withSpan<T>(
    name: string,
    fn: (span: ITelemetrySpan) => Promise<T>,
    properties?: TelemetryProperties
  ): Promise<T>;

  /**
   * Create a child telemetry instance with additional default properties.
   *
   * Useful for component/plugin-specific enrichment.
   * Child spans will inherit these properties.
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
 * Default implementation of ITelemetrySpan.
 *
 * Tracks duration automatically and sends telemetry on end().
 */
export class TelemetrySpan implements ITelemetrySpan {
  private readonly startTime = Date.now();
  private readonly properties: TelemetryProperties;
  private ended = false;
  private errorRecorded = false;

  constructor(
    private readonly name: string,
    private readonly telemetry: ITelemetry,
    initialProperties: TelemetryProperties = {}
  ) {
    this.properties = { ...initialProperties };
  }

  setAttribute(key: string, value: string | number | boolean): void {
    if (this.ended) {
      return;
    }
    this.properties[key] = String(value);
  }

  recordError(error: Error | unknown): void {
    if (this.ended) {
      return;
    }
    this.errorRecorded = true;

    if (error instanceof Error) {
      this.properties.errorType = error.name;
      // Sanitize and truncate error message
      this.properties.errorMessage = error.message
        .replace(/([A-Za-z]:)?[\\/][^\s]+/g, '[path]')
        .replace(/\s+/g, ' ')
        .slice(0, 500);
    } else {
      this.properties.errorType = typeof error;
      this.properties.errorMessage = String(error).slice(0, 500);
    }
  }

  end(): void {
    if (this.ended) {
      return;
    }
    this.ended = true;

    const durationMs = Date.now() - this.startTime;
    this.properties.status = this.errorRecorded ? 'error' : 'success';

    this.telemetry.sendEvent(this.name, this.properties, { durationMs });
  }
}

/**
 * No-op telemetry span for when telemetry is disabled.
 */
export class NoOpTelemetrySpan implements ITelemetrySpan {
  setAttribute(_key: string, _value: string | number | boolean): void {
    // no-op
  }

  recordError(_error: Error | unknown): void {
    // no-op
  }

  end(): void {
    // no-op
  }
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

  startSpan(_name: string, _properties?: TelemetryProperties): ITelemetrySpan {
    return new NoOpTelemetrySpan();
  }

  async withSpan<T>(
    _name: string,
    fn: (span: ITelemetrySpan) => Promise<T>,
    _properties?: TelemetryProperties
  ): Promise<T> {
    // Still execute the function, just with a no-op span
    return fn(new NoOpTelemetrySpan());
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
