/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { IPlatformContext, PlatformType } from 'salesforce-metadata-visualizer-core';
import { VSCodeFileSystem } from './VSCodeFileSystem';
import { VSCodeLogger } from './VSCodeLogger';
import { VSCodeConfigStore } from './VSCodeConfigStore';
import { VSCodeUIRenderer } from './VSCodeUIRenderer';
import { VSCodePluginProvider } from './VSCodePluginProvider';

/**
 * Options for creating VS Code platform context
 */
export interface VSCodePlatformContextOptions {
  extensionContext: vscode.ExtensionContext;
  debug?: boolean;
}

/**
 * VS Code-specific platform data
 */
export interface VSCodePlatformData {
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
 * This class provides VS Code-specific implementations of all platform abstractions,
 * allowing the framework to run in VS Code without any direct dependencies on VS Code APIs.
 *
 * @example
 * ```typescript
 * export async function activate(context: vscode.ExtensionContext) {
 *   // Create platform context
 *   const platformContext = new VSCodePlatformContext({
 *     extensionContext: context,
 *     debug: false
 *   });
 *
 *   // Use with framework
 *   const pluginManager = new PluginManager(platformContext);
 *   const engine = new VisualizationEngine(platformContext, pluginManager);
 *   // ...
 * }
 * ```
 */
export class VSCodePlatformContext implements IPlatformContext {
  public readonly platformType: PlatformType = PlatformType.VSCode;
  public readonly fileSystem: VSCodeFileSystem;
  public readonly logger: VSCodeLogger;
  public readonly config: VSCodeConfigStore;
  public readonly ui: VSCodeUIRenderer;
  public readonly pluginProvider: VSCodePluginProvider;
  public readonly storagePath: string;
  public readonly globalStoragePath: string;
  public readonly version: string;
  public readonly platformData: Record<string, unknown>;

  private extensionContext: vscode.ExtensionContext;
  private disposed: boolean = false;

  constructor(options: VSCodePlatformContextOptions) {
    const { extensionContext, debug = false } = options;

    this.extensionContext = extensionContext;

    // Initialize platform-specific implementations
    this.fileSystem = new VSCodeFileSystem();
    this.logger = new VSCodeLogger(debug);
    this.config = new VSCodeConfigStore();
    this.ui = new VSCodeUIRenderer();
    this.pluginProvider = new VSCodePluginProvider();

    // Set up storage paths
    this.storagePath =
      extensionContext.storageUri?.fsPath || extensionContext.globalStorageUri.fsPath;
    this.globalStoragePath = extensionContext.globalStorageUri.fsPath;

    // Get version from package.json
    const packageJson = extensionContext.extension?.packageJSON;
    this.version = packageJson?.version || '0.0.0';

    // Store VS Code-specific platform data
    const vscodeData: VSCodePlatformData = {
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
  public getVSCodeData(): VSCodePlatformData {
    return this.platformData.vscode as VSCodePlatformData;
  }

  /**
   * Dispose of platform resources
   */
  public dispose(): void {
    if (this.disposed) {
      return;
    }

    this.logger.info('Disposing VSCodePlatformContext...');

    // Clean up resources if needed
    // (Current implementations don't require cleanup, but this is here for future use)

    this.disposed = true;
    this.logger.info('VSCodePlatformContext disposed');
  }

  /**
   * Check if context has been disposed
   */
  public isDisposed(): boolean {
    return this.disposed;
  }
}
