/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import * as path from 'path';
import { IPlatformContext, PLUGINS_DIR } from '@salesforce/metadata-core-sdk';
import { VisualizerFileSystem } from './VisualizerFileSystem';
import { VisualizerLogger } from './VisualizerLogger';

/**
 * Options for creating VS Code platform context
 */
export interface VisualizerPlatformContextOptions {
  debug?: boolean;
  extensionUri: vscode.Uri;
}

/**
 * VS Code implementation of IPlatformContext
 *
 * This class provides VS Code specific implementations of all platform abstractions,
 * allowing the framework to run in VS Code without any direct dependencies on VS Code APIs.
 *
 * React builds base path follows the structure from build-react-apps.mjs:
 * - Build script outputs to: dist/plugins/{pluginId}/ui/
 * - CopyWebpackPlugin copies to: {extensionUri}/plugins/{pluginId}/ui/
 * - Base path provided: {extensionUri}/plugins
 * - Framework constructs: {basePath}/{pluginId}/ui
 */
export class VisualizerPlatformContext implements IPlatformContext {
  public readonly fileSystem: VisualizerFileSystem;
  public readonly logger: VisualizerLogger;
  public readonly reactBuildsBasePath: string;

  constructor(options: VisualizerPlatformContextOptions) {
    const { debug = false, extensionUri } = options;

    // Initialize platform specific implementations
    this.fileSystem = new VisualizerFileSystem();
    this.logger = new VisualizerLogger(debug);

    // Set React builds base path (matches structure from build-react-apps.mjs)
    // Build script outputs to: dist/plugins/{pluginId}/ui/
    // CopyWebpackPlugin copies to: {extensionUri}/plugins/{pluginId}/ui/
    // Framework will construct: {reactBuildsBasePath}/{pluginId}/ui
    this.reactBuildsBasePath = path.join(extensionUri.fsPath, PLUGINS_DIR);
  }
}
