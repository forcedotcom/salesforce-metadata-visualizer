/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  ILogger,
  ITelemetry,
  ITelemetrySpan,
  TelemetrySpan,
  TelemetryMeasurements,
  TelemetryProperties,
} from '@salesforce/metadata-core-sdk';
import { CoreExtensionService } from '../services/CoreExtensionService';

interface VSCodeTelemetryProviderOptions {
  defaultProps?: TelemetryProperties;
  logger?: ILogger;
}

function coerceErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message || error.name;
  }
  return typeof error === 'string' ? error : JSON.stringify(error);
}

function sanitizeMessage(message: string): string {
  // Best-effort path scrubbing. Keep it simple and low-risk.
  return message
    .replace(/([A-Za-z]:)?[\\/][^\s]+/g, '[path]')
    .replace(/\s+/g, ' ')
    .slice(0, 500);
}

/**
 * VS Code Telemetry Provider
 *
 * Platform-specific implementation of ITelemetry for VS Code.
 * Delegates to Core Extension's TelemetryService for actual publishing.
 */
export class VSCodeTelemetryProvider implements ITelemetry {
  private readonly defaultProps: TelemetryProperties;
  private readonly logger: ILogger | undefined;

  constructor(options: VSCodeTelemetryProviderOptions = {}) {
    this.defaultProps = options.defaultProps ?? {};
    this.logger = options.logger;
  }

  public sendEvent(
    eventName: string,
    properties?: TelemetryProperties,
    measurements?: TelemetryMeasurements
  ): void {
    try {
      const telemetryService = CoreExtensionService.getTelemetryService();
      const mergedProps = { ...this.defaultProps, ...properties };

      this.logger?.debug('[Telemetry] sendEvent:', eventName, mergedProps, measurements);

      telemetryService.sendCommandEvent(eventName, undefined, mergedProps, measurements);
    } catch (error) {
      this.logger?.warn('[Telemetry] sendEvent error:', error);
      // Telemetry must never break functionality.
    }
  }

  public sendException(
    exceptionName: string,
    error: unknown,
    properties?: TelemetryProperties
  ): void {
    try {
      const telemetryService = CoreExtensionService.getTelemetryService();
      const message = sanitizeMessage(coerceErrorMessage(error));
      // Core's sendException does not support extra properties; we keep the signature for portability.
      telemetryService.sendException(exceptionName, message);

      // Also emit a structured event so we can include properties in AppInsights (best-effort).
      if (properties && Object.keys(properties).length > 0) {
        telemetryService.sendCommandEvent(
          `${exceptionName}.context`,
          undefined,
          { ...this.defaultProps, ...properties },
          undefined
        );
      }
    } catch {
      // Telemetry must never break functionality.
    }
  }

  public startSpan(name: string, properties?: TelemetryProperties): ITelemetrySpan {
    // Merge default properties with span-specific properties
    const mergedProperties = { ...this.defaultProps, ...properties };
    return new TelemetrySpan(name, this, mergedProperties);
  }

  public async withSpan<T>(
    name: string,
    fn: (span: ITelemetrySpan) => Promise<T>,
    properties?: TelemetryProperties
  ): Promise<T> {
    const span = this.startSpan(name, properties);
    try {
      const result = await fn(span);
      span.end();
      return result;
    } catch (error) {
      span.recordError(error);
      span.end();
      throw error;
    }
  }

  public createChild(defaultProperties: TelemetryProperties): ITelemetry {
    return new VSCodeTelemetryProvider({
      defaultProps: { ...this.defaultProps, ...defaultProperties },
      logger: this.logger,
    });
  }

  public isTelemetryEnabled(): boolean {
    try {
      const telemetryService = CoreExtensionService.getTelemetryService();
      const enabled = telemetryService.isTelemetryExtensionConfigurationEnabled();
      this.logger?.debug('[Telemetry] isTelemetryEnabled:', enabled);
      return enabled;
    } catch (error) {
      this.logger?.warn('[Telemetry] isTelemetryEnabled error:', error);
      return false;
    }
  }

  public async dispose(): Promise<void> {
    // No-op: Core owns lifecycle.
  }
}
