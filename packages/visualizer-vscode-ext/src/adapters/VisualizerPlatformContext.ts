/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import {
  IPlatformContext,
  PlatformType,
  IVisualizerPluginProvider,
} from 'salesforce-metadata-visualizer-core';
import { VisualizerFileSystem } from './VisualizerFileSystem';
import { VisualizerLogger } from './VisualizerLogger';
import { VisualizerConfigStore } from './VisualizerConfigStore';
import { VisualizerUIRenderer } from './VisualizerUIRenderer';
import { VisualizerPluginProvider } from './VisualizerPluginProvider';

/**
 * Options for creating VS Code platform context
 */
export interface VisualizerPlatformContextOptions {
  extensionContext: vscode.ExtensionContext;
  debug?: boolean;
}

/**
 * VS Code specific platform data
 */
export interface VisualizerPlatformData {
  extensionContext: vscode.ExtensionContext;
  extensionUri: vscode.Uri;
  extensionPath: string;
  globalStorageUri: vscode.Uri;
  storageUri?: vscode.Uri;
  logUri: vscode.Uri;
}

/**
 * VS Code implementation of IPlatformContext
 *
 * This class provides VS Code specific implementations of all platform abstractions,
 * allowing the framework to run in VS Code without any direct dependencies on VS Code APIs.
 *
 */
export class VisualizerPlatformContext implements IPlatformContext {
  public readonly platformType: PlatformType = PlatformType.VSCode;
  public readonly fileSystem: VisualizerFileSystem;
  public readonly logger: VisualizerLogger;
  public readonly config: VisualizerConfigStore;
  public readonly ui: VisualizerUIRenderer;
  public readonly visualizerPluginProvider: IVisualizerPluginProvider;
  public readonly storagePath: string;
  public readonly globalStoragePath: string;
  public readonly version: string;
  public readonly platformData: Record<string, unknown>;

  private extensionContext: vscode.ExtensionContext;
  private disposed: boolean = false;

  constructor(options: VisualizerPlatformContextOptions) {
    const { extensionContext, debug = false } = options;

    this.extensionContext = extensionContext;

    // Initialize platform-specific implementations
    this.fileSystem = new VisualizerFileSystem();
    this.logger = new VisualizerLogger(debug);
    this.config = new VisualizerConfigStore();
    this.ui = new VisualizerUIRenderer();
    this.visualizerPluginProvider = new VisualizerPluginProvider();

    // Set up storage paths
    this.storagePath =
      extensionContext.storageUri?.fsPath || extensionContext.globalStorageUri.fsPath;
    this.globalStoragePath = extensionContext.globalStorageUri.fsPath;

    // Get version from package.json
    const packageJson = extensionContext.extension?.packageJSON;
    this.version = packageJson?.version || '0.0.0';

    // Store VS Code-specific platform data
    const vscodeData: VisualizerPlatformData = {
      extensionContext,
      extensionUri: extensionContext.extensionUri,
      extensionPath: extensionContext.extensionPath,
      globalStorageUri: extensionContext.globalStorageUri,
      storageUri: extensionContext.storageUri,
      logUri: extensionContext.logUri,
    };

    this.platformData = {
      vscode: vscodeData,
    };
  }

  /**
   * Get the VS Code extension context
   */
  public getExtensionContext(): vscode.ExtensionContext {
    return this.extensionContext;
  }

  /**
   * Get typed VS Code platform data
   */
  public getVSCodeData(): VisualizerPlatformData {
    return this.platformData.vscode as VisualizerPlatformData;
  }

  /**
   * Dispose of platform resources
   */
  public dispose(): void {
    if (this.disposed) {
      return;
    }

    this.logger.info('Disposing VisualizerPlatformContext...');

    // Clean up resources if needed
    // (Current implementations don't require cleanup, but this is here for future use)

    this.disposed = true;
    this.logger.info('VisualizerPlatformContext disposed');
  }

  /**
   * Check if context has been disposed
   */
  public isDisposed(): boolean {
    return this.disposed;
  }
}
