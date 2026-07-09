/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import {
  IPlatformContext,
  ITelemetry,
  NoOpTelemetry,
  PLUGINS_DIR,
  PLUGINS_DIST_DIR,
} from '@salesforce/metadata-core-sdk';
import { VisualizerFileSystem } from './VisualizerFileSystem';
import { VisualizerLogger } from './VisualizerLogger';

/**
 * Options for creating VS Code platform context
 */
export interface VisualizerPlatformContextOptions {
  debug?: boolean;
  extensionUri: vscode.Uri;
  telemetry?: ITelemetry;
  pluginSettings?: Record<string, unknown>;
}

/**
 * VS Code implementation of IPlatformContext
 *
 * This class provides VS Code specific implementations of all platform abstractions,
 * allowing the framework to run in VS Code without any direct dependencies on VS Code APIs.
 */
export class VisualizerPlatformContext implements IPlatformContext {
  public readonly fileSystem: VisualizerFileSystem;
  public readonly logger: VisualizerLogger;
  public readonly telemetry: ITelemetry;
  public readonly pluginSettings?: Record<string, unknown>;
  public readonly reactBuildsBasePath: string;

  constructor(options: VisualizerPlatformContextOptions) {
    const { debug = false, extensionUri, telemetry, pluginSettings } = options;

    // Initialize platform specific implementations
    this.fileSystem = new VisualizerFileSystem();
    this.logger = new VisualizerLogger(debug);
    this.telemetry = telemetry ?? new NoOpTelemetry();
    this.pluginSettings = pluginSettings;

    // React builds base path follows the structure from build-react-apps.js:
    // Build script outputs to: {PLUGINS_DIST_DIR}/plugins/{pluginId}/ui/
    // CopyWebpackPlugin copies to: {extensionUri}/{PLUGINS_DIST_DIR}/plugins/{pluginId}/ui/
    // Framework will construct: {reactBuildsBasePath}/{pluginId}/ui
    // Note: extensionUri points to extension root, webpack outputs to {PLUGINS_DIST_DIR}/
    this.reactBuildsBasePath = this.fileSystem.join(
      extensionUri.fsPath,
      PLUGINS_DIST_DIR,
      PLUGINS_DIR
    );
  }
}
