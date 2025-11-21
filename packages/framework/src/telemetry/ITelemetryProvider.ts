/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Platform-Agnostic Telemetry Provider Interface
 *
 * This interface defines the contract for telemetry implementations across different platforms.
 * The framework uses this interface without knowing the underlying implementation details.
 *
 * Implementations:
 * - VSCodeTelemetryProvider: Wraps Core Extension's TelemetryService for VS Code
 * - NoOpTelemetryProvider: Silent implementation for testing or disabled telemetry
 * - Custom implementations: Teams can provide their own for other platforms
 *
 * Design Principles:
 * - Platform-agnostic: No VS Code dependencies in this interface
 * - Simple API: Only essential methods for sending events and exceptions
 * - Optional: Framework works without telemetry (uses NoOp by default)
 * - Type-safe: Strong typing for properties and measurements
 *
 * @example VS Code implementation
 * ```typescript
 * class VSCodeTelemetryProvider implements ITelemetryProvider {
 *   sendEvent(eventName: string, properties?, measurements?): void {
 *     const coreService = CoreExtensionService.getTelemetryService();
 *     coreService.sendTelemetryEvent(eventName, properties, measurements);
 *   }
 * }
 * ```
 */
export interface ITelemetryProvider {
  /**
   * Send a telemetry event
   *
   * Events track user actions, feature usage, and system state.
   * Use this for tracking:
   * - ADOPTION: How features are discovered and used
   * - ENGAGEMENT: How users interact with features
   * - PERFORMANCE: How long operations take
   *
   * @param eventName - Unique event identifier (e.g., 'plugin.loaded', 'visualization.rendered')
   * @param properties - Optional string key-value pairs for context
   * @param measurements - Optional numeric key-value pairs for metrics
   *
   * @example
   * ```typescript
   * telemetryProvider.sendEvent(
   *   'visualization.rendered',
   *   {
   *     metadataType: 'flow',
   *     viewMode: 'sideBySide'
   *   },
   *   {
   *     parseTime: 123.45,
   *     totalTime: 456.78
   *   }
   * );
   * ```
   */
  sendEvent(
    eventName: string,
    properties?: Record<string, string>,
    measurements?: Record<string, number>
  ): void;

  /**
   * Send an exception/error event
   *
   * Exceptions track errors and reliability issues.
   * Use this for tracking:
   * - RELIABILITY: Error rates and failure patterns
   * - Diagnostics: Stack traces and error context
   *
   * Note: Error messages should be sanitized to remove PII before calling this method.
   *
   * @param exceptionName - Name/category of the exception
   * @param exceptionMessage - Error message (should be sanitized)
   * @param properties - Optional context about the error
   *
   * @example
   * ```typescript
   * try {
   *   await parseMetadata(file);
   * } catch (error) {
   *   const sanitized = error.message.replace(/\/.*\//g, '[PATH]/');
   *   telemetryProvider.sendException(
   *     'metadata_parse_error',
   *     sanitized,
   *     { metadataType: 'flow', errorType: 'xml_parsing' }
   *   );
   * }
   * ```
   */
  sendException(
    exceptionName: string,
    exceptionMessage: string,
    properties?: Record<string, string>
  ): void;

  /**
   * Check if telemetry is enabled
   *
   * Telemetry can be disabled by:
   * - User opt-out in VSCode settings (telemetry.telemetryLevel = 'off')
   * - Platform-specific configuration
   * - Testing/development mode
   *
   * The framework checks this before sending events to avoid unnecessary work.
   *
   * @returns true if telemetry is enabled and events will be sent
   */
  isTelemetryEnabled(): boolean;

  /**
   * Dispose and cleanup resources
   *
   * Called during extension deactivation to:
   * - Flush any pending telemetry
   * - Close connections
   * - Release resources
   *
   * @returns Promise that resolves when cleanup is complete
   */
  dispose(): Promise<void>;
}

/**
 * No-Op Telemetry Provider
 *
 * Silent implementation that does nothing.
 * Used when telemetry is disabled or not configured.
 *
 * @example
 * ```typescript
 * const telemetryProvider = new NoOpTelemetryProvider();
 * // All methods are safe to call but do nothing
 * telemetryProvider.sendEvent('test'); // No-op
 * ```
 */
export class NoOpTelemetryProvider implements ITelemetryProvider {
  /**
   * No-op: Does not send event
   */
  sendEvent(
    _eventName: string,
    _properties?: Record<string, string>,
    _measurements?: Record<string, number>
  ): void {
    // Intentionally empty - no telemetry sent
  }

  /**
   * No-op: Does not send exception
   */
  sendException(
    _exceptionName: string,
    _exceptionMessage: string,
    _properties?: Record<string, string>
  ): void {
    // Intentionally empty - no telemetry sent
  }

  /**
   * Always returns false since this is a no-op provider
   */
  isTelemetryEnabled(): boolean {
    return false;
  }

  /**
   * No-op: Nothing to dispose
   */
  async dispose(): Promise<void> {
    // Intentionally empty - no resources to clean up
  }
}
