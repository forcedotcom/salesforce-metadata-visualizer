/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  ITelemetry,
  TelemetryMeasurements,
  TelemetryProperties,
} from '@salesforce/metadata-core-sdk';
import { CoreExtensionService } from '../services/CoreExtensionService';

function coerceErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message || error.name;
  }
  return typeof error === 'string' ? error : JSON.stringify(error);
}

function sanitizeMessage(message: string): string {
  // Best-effort path scrubbing. Keep it simple and low-risk.
  return message
    .replace(/([A-Za-z]:)?[\\/][^\\s]+/g, '[path]')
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

  constructor(defaultProps: TelemetryProperties = {}) {
    this.defaultProps = defaultProps;
  }

  public sendEvent(
    eventName: string,
    properties?: TelemetryProperties,
    measurements?: TelemetryMeasurements
  ): void {
    try {
      const telemetryService = CoreExtensionService.getTelemetryService();
      telemetryService.sendCommandEvent(
        eventName,
        undefined,
        { ...this.defaultProps, ...properties },
        measurements
      );
    } catch {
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

  public createChild(defaultProperties: TelemetryProperties): ITelemetry {
    return new VSCodeTelemetryProvider({ ...this.defaultProps, ...defaultProperties });
  }

  public isTelemetryEnabled(): boolean {
    try {
      const telemetryService = CoreExtensionService.getTelemetryService();
      return telemetryService.isTelemetryExtensionConfigurationEnabled();
    } catch {
      return false;
    }
  }

  public async dispose(): Promise<void> {
    // No-op: Core owns lifecycle.
  }
}
