/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { ITelemetryProvider } from 'salesforce-metadata-visualizer-core';
import { CoreExtensionService } from '../services/CoreExtensionService';

/**
 * VS Code Telemetry Provider
 *
 * Platform-specific implementation of ITelemetryProvider for VS Code.
 * Wraps the Core Extension's TelemetryService to provide telemetry functionality.
 *
 * Architecture:
 * - Framework defines ITelemetryProvider interface (platform-agnostic)
 * - This class implements that interface for VS Code platform
 * - Delegates to Core Extension's TelemetryService for actual telemetry
 * - Core handles AppInsights + O11y + file logging automatically
 *
 * Benefits:
 * - Framework remains platform-agnostic
 * - Reuses battle-tested Core Extension telemetry
 * - Minimal code - just a thin wrapper
 * - O11y support included (no extra work)
 *
 * @example
 * ```typescript
 * // During extension activation
 * CoreExtensionService.loadDependencies(context);
 * const telemetryProvider = new VSCodeTelemetryProvider();
 *
 * // Initialize framework with telemetry
 * const pluginManager = new PluginManager(platformContext, telemetryProvider);
 *
 * // Send events
 * telemetryProvider.sendEvent('command.executed', { commandName: 'visualize' });
 * ```
 */
export class VSCodeTelemetryProvider implements ITelemetryProvider {
  /**
   * Send a telemetry event to Core Extension's TelemetryService
   *
   * Core automatically sends to:
   * - Application Insights (using aiKey from package.json)
   * - O11y (using o11yUploadEndpoint from package.json)
   * - Local file (in development mode)
   *
   * @param eventName - Name of the event
   * @param properties - Optional string properties
   * @param measurements - Optional numeric measurements
   */
  public sendEvent(
    eventName: string,
    properties?: Record<string, string>,
    measurements?: Record<string, number>
  ): void {
    try {
      const telemetryService = CoreExtensionService.getTelemetryService();
      // Use sendCommandEvent (same as einstein-gpt and ui-preview extensions)
      // Signature: sendCommandEvent(commandName?, hrstart?, properties?, measurements?)
      telemetryService.sendCommandEvent(eventName, undefined, properties, measurements);
    } catch (error) {
      // Fail silently - telemetry should never break functionality
      console.warn('[VSCodeTelemetryProvider] Failed to send event:', error);
    }
  }

  /**
   * Send an exception event to Core Extension's TelemetryService
   *
   * @param exceptionName - Name of the exception
   * @param exceptionMessage - Exception message
   * @param properties - Optional context properties (not supported by Core's sendException)
   */
  public sendException(
    exceptionName: string,
    exceptionMessage: string,
    _properties?: Record<string, string>
  ): void {
    try {
      const telemetryService = CoreExtensionService.getTelemetryService();
      // Core's sendException only takes name and message (no properties parameter)
      telemetryService.sendException(exceptionName, exceptionMessage);
    } catch (error) {
      // Fail silently - telemetry should never break functionality
      console.warn('[VSCodeTelemetryProvider] Failed to send exception:', error);
    }
  }

  /**
   * Check if telemetry is enabled
   *
   * Core Extension checks VS Code telemetry settings (telemetry.telemetryLevel).
   * Note: This method is synchronous in ITelemetryProvider but Core's method is async.
   * We handle this by caching the result or returning true by default.
   *
   * @returns true if telemetry is enabled (best effort)
   */
  public isTelemetryEnabled(): boolean {
    try {
      const telemetryService = CoreExtensionService.getTelemetryService();
      // Core's isTelemetryEnabled is async, but our interface is sync
      // Use isTelemetryExtensionConfigurationEnabled as fallback (synchronous)
      return telemetryService.isTelemetryExtensionConfigurationEnabled();
    } catch (error) {
      // If Core is not initialized, assume telemetry is disabled
      console.warn('[VSCodeTelemetryProvider] Failed to check telemetry status:', error);
      return false;
    }
  }

  /**
   * Dispose telemetry resources
   *
   * Core Extension handles disposal, so this is a no-op.
   * We don't dispose Core's service as it's shared across extensions.
   */
  public async dispose(): Promise<void> {
    // No-op: Core Extension manages TelemetryService lifecycle
    // It will be disposed when Core Extension deactivates
  }
}
