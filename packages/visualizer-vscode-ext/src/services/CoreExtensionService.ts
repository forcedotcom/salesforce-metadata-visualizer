/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { extensions, type ExtensionContext } from 'vscode';
import type { TelemetryServiceInterface } from '@salesforce/vscode-service-provider';

/**
 * Core Extension Service
 *
 * Manages integration with the Salesforce Core Extension (salesforcedx-vscode-core).
 * Provides access to shared services like TelemetryService.
 *
 * Architecture:
 * - Core Extension is listed as an extensionDependency in package.json
 * - VS Code ensures Core loads before this extension
 * - Core exports an API with services that can be accessed by dependent extensions
 * - This service wraps that API for type-safe access
 *
 * Services provided by Core:
 * - TelemetryService: Unified telemetry with AppInsights + O11y
 * - Other services (may be added in future)
 *
 * @example Usage
 * ```typescript
 * // During extension activation
 * CoreExtensionService.loadDependencies(context);
 *
 * // Get telemetry service
 * const telemetryService = CoreExtensionService.getTelemetryService();
 * telemetryService.sendEventData('my.event', { prop: 'value' });
 * ```
 */
export class CoreExtensionService {
  private static readonly CORE_EXTENSION_ID = 'salesforce.salesforcedx-vscode-core';

  /**
   * Telemetry service instance from Core Extension
   * Initialized in loadDependencies()
   */
  private static telemetryService: TelemetryServiceInterface;

  /**
   * Track initialization state to prevent duplicate initialization
   */
  private static initialized = false;

  /**
   * Load and initialize Core Extension dependencies
   *
   * This method must be called during extension activation (activate function)
   * BEFORE using any Core Extension services.
   *
   * Steps:
   * 1. Get Core Extension API
   * 2. Extract extension metadata (aiKey, name, version) from package.json
   * 3. Initialize TelemetryService with extension context
   *
   * @param context - VS Code extension context from activate()
   * @throws Error if Core Extension is not found (should never happen due to extensionDependencies)
   */
  public static async loadDependencies(context: ExtensionContext): Promise<void> {
    // Prevent duplicate initialization
    if (this.initialized) {
      console.log('[CoreExtensionService] Already initialized, skipping');
      return;
    }

    try {
      console.log('[CoreExtensionService] Loading Core Extension dependencies...');

      // Get Core Extension
      const coreExtension = extensions.getExtension(this.CORE_EXTENSION_ID);
      if (!coreExtension) {
        throw new Error(
          `Core Extension '${this.CORE_EXTENSION_ID}' not found. ` +
            `Make sure it's listed in extensionDependencies.`
        );
      }

      // Get Core API
      const coreApi = coreExtension.exports;
      if (!coreApi || !coreApi.services || !coreApi.services.TelemetryService) {
        throw new Error(
          `Core Extension API is missing TelemetryService. ` +
            `Core Extension may be outdated or incompatible.`
        );
      }

      // Extract extension metadata from package.json
      const packageJson = context.extension.packageJSON;
      const extensionName = packageJson.name;

      // Initialize TelemetryService
      // Core provides a singleton per extension via getInstance(extensionName)
      this.telemetryService = coreApi.services.TelemetryService.getInstance(extensionName);
      await this.telemetryService.initializeService(context);

      this.initialized = true;
      console.log('[CoreExtensionService] Successfully initialized');
    } catch (error) {
      console.error('[CoreExtensionService] Failed to initialize:', error);
      throw error;
    }
  }

  /**
   * Get the TelemetryService instance
   *
   * @returns TelemetryServiceInterface from Core Extension
   * @throws Error if loadDependencies() has not been called
   */
  public static getTelemetryService(): TelemetryServiceInterface {
    if (!this.initialized || !this.telemetryService) {
      throw new Error(
        'CoreExtensionService not initialized. Call loadDependencies() first during activation.'
      );
    }
    return this.telemetryService;
  }

  /**
   * Check if Core Extension services are initialized
   *
   * @returns true if loadDependencies() has been called successfully
   */
  public static isInitialized(): boolean {
    return this.initialized;
  }
}
