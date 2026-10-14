/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { ILogger } from '@salesforce/metadata-core-sdk';

/**
 * VS Code configuration utility
 *
 * Provides a common utility for accessing VS Code workspace configuration
 * without directly using VS Code APIs throughout the extension code.
 */
export class VisualizerConfigStore {
  /** Configuration section prefix for all visualizer settings */
  private static readonly CONFIG_SECTION = 'salesforce.metadataVisualizer';

  /** Extension ID derived from package.json via extension context (set during initialization) */
  private static extensionId: string = '';
  private static logger: ILogger | undefined;

  /**
   * Set logger for diagnostic output. Call during activation.
   */
  static setLogger(logger: ILogger): void {
    VisualizerConfigStore.logger = logger;
  }

  /**
   * Initialize the config store with extension context.
   * Must be called during extension activation to set up extension ID from package.json.
   *
   * @param context VS Code extension context
   */
  static initialize(context: vscode.ExtensionContext): void {
    VisualizerConfigStore.extensionId = context.extension.id;
  }

  /**
   * Get the extension ID (derived from package.json publisher.name)
   */
  static get EXTENSION_ID(): string {
    if (!VisualizerConfigStore.extensionId) {
      VisualizerConfigStore.logger?.warn(
        'Extension ID not initialized. Call initialize() during activation.'
      );
    }
    return VisualizerConfigStore.extensionId;
  }

  /**
   * Get configuration value
   */
  get<T = unknown>(key: string, defaultValue?: T, resource?: vscode.Uri): T | undefined {
    const config = resource
      ? vscode.workspace.getConfiguration(VisualizerConfigStore.CONFIG_SECTION, resource)
      : vscode.workspace.getConfiguration(VisualizerConfigStore.CONFIG_SECTION);
    return config.get<T>(key, defaultValue as T);
  }

  /**
   * Get the settings filter query for opening VS Code settings
   * filtered to this extension's settings.
   *
   * @returns The filter query string for workbench.action.openSettings
   */
  static getSettingsFilterQuery(): string {
    return `@ext:${VisualizerConfigStore.EXTENSION_ID}`;
  }

  /** Reset static state — used during deactivation and test isolation. */
  static reset(): void {
    VisualizerConfigStore.extensionId = '';
    VisualizerConfigStore.logger = undefined;
  }
}
