/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { extensions, type ExtensionContext } from 'vscode';
import { ILogger } from '@salesforce/metadata-core-sdk';

type TelemetryProperties = Record<string, string>;
type TelemetryMeasurements = Record<string, number>;
export type ExtensionPackageJson = { name?: unknown };

/**
 * Minimal shape of the Core extension telemetry service we rely on.
 */
export type CoreTelemetryService = {
  initializeService: (context: ExtensionContext) => Promise<void>;
  sendCommandEvent: (
    commandName?: string,
    hrstart?: unknown,
    properties?: TelemetryProperties,
    measurements?: TelemetryMeasurements
  ) => void;
  sendException: (exceptionName: string, exceptionMessage: string) => void;
  isTelemetryExtensionConfigurationEnabled: () => boolean;
  sendExtensionActivationEvent: (hrstart: [number, number] | number) => void;
  sendExtensionDeactivationEvent: () => void;
};

type CoreExtensionApi = {
  services?: {
    TelemetryService?: {
      getInstance: (extensionName?: string) => CoreTelemetryService;
    };
  };
};

/**
 * Core Extension Service
 *
 * Manages integration with the Salesforce Core Extension (salesforcedx-vscode-core).
 * Provides access to shared services like TelemetryService.
 */
export class CoreExtensionService {
  private static readonly CORE_EXTENSION_ID = 'salesforce.salesforcedx-vscode-core';

  private static telemetryService: CoreTelemetryService | undefined;
  private static initialized = false;
  private static logger: ILogger | undefined;

  /**
   * Set logger for diagnostic output. Call before loadDependencies().
   */
  public static setLogger(logger: ILogger): void {
    this.logger = logger;
  }

  /**
   * Load and initialize Core Extension dependencies (best-effort).
   *
   * Must be called during activation before using getTelemetryService().
   */
  public static async loadDependencies(context: ExtensionContext): Promise<void> {
    if (this.initialized) {
      return;
    }

    const coreExtension = extensions.getExtension<CoreExtensionApi>(this.CORE_EXTENSION_ID);
    if (!coreExtension) {
      throw new Error(
        `Core Extension '${this.CORE_EXTENSION_ID}' not found. Make sure it's listed in extensionDependencies.`
      );
    }

    this.logger?.debug(
      `[CoreExtensionService] Core Extension found. isActive: ${coreExtension.isActive}`
    );

    if (!coreExtension.isActive) {
      this.logger?.debug('[CoreExtensionService] Activating Core Extension...');
      await coreExtension.activate();
      this.logger?.debug('[CoreExtensionService] Core Extension activated successfully.');
    }

    const coreApi = coreExtension.exports;
    const telemetryFactory = coreApi?.services?.TelemetryService;
    if (!telemetryFactory?.getInstance) {
      throw new Error(
        `Core Extension API is missing services.TelemetryService.getInstance(). Core Extension may be outdated or incompatible.`
      );
    }

    const packageJson = context.extension.packageJSON as ExtensionPackageJson;
    const extensionName = typeof packageJson.name === 'string' ? packageJson.name : undefined;
    this.logger?.debug(
      '[CoreExtensionService] Initializing telemetry for extension:',
      extensionName
    );

    this.telemetryService = telemetryFactory.getInstance(extensionName);
    await this.telemetryService.initializeService(context);

    const isEnabled = this.telemetryService.isTelemetryExtensionConfigurationEnabled();
    this.logger?.debug('[CoreExtensionService] Telemetry initialized. Enabled:', isEnabled);

    this.initialized = true;
  }

  public static getTelemetryService(): CoreTelemetryService {
    if (!this.initialized || !this.telemetryService) {
      throw new Error(
        'CoreExtensionService not initialized. Call loadDependencies() during activation.'
      );
    }
    return this.telemetryService;
  }

  public static isInitialized(): boolean {
    return this.initialized;
  }

  /** Reset static state — used during deactivation and test isolation. */
  static reset(): void {
    CoreExtensionService.initialized = false;
    CoreExtensionService.telemetryService = undefined;
    CoreExtensionService.logger = undefined;
  }
}
