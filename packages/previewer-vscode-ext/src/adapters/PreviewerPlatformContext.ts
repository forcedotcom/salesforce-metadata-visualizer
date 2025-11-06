/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import {
  IPlatformContext,
  PlatformType,
  IPreviewerPluginProvider,
} from 'salesforce-metadata-visualizer-core';
import { PreviewerFileSystem } from './PreviewerFileSystem';
import { PreviewerLogger } from './PreviewerLogger';
import { PreviewerConfigStore } from './PreviewerConfigStore';
import { PreviewerUIRenderer } from './PreviewerUIRenderer';
import { PreviewerPluginProvider } from './PreviewerPluginProvider';

/**
 * Options for creating VS Code platform context
 */
export interface PreviewerPlatformContextOptions {
  extensionContext: vscode.ExtensionContext;
  debug?: boolean;
}

/**
 * VS Code specific platform data
 */
export interface PreviewerPlatformData {
  extensionContext: vscode.ExtensionContext;
  extensionUri: vscode.Uri;
  extensionPath: string;
  globalStorageUri: vscode.Uri;
  storageUri?: vscode.Uri;
  logUri: vscode.Uri;
}

/**
 * VS Code implementation of IPlatformContext for previewer extension
 *
 * This class provides VS Code specific implementations of all platform abstractions,
 * allowing the framework to run in VS Code without any direct dependencies on VS Code APIs.
 */
export class PreviewerPlatformContext implements IPlatformContext {
  public readonly platformType: PlatformType = PlatformType.VSCode;
  public readonly fileSystem: PreviewerFileSystem;
  public readonly logger: PreviewerLogger;
  public readonly config: PreviewerConfigStore;
  public readonly ui: PreviewerUIRenderer;
  public readonly previewerPluginProvider: IPreviewerPluginProvider;
  public readonly storagePath: string;
  public readonly globalStoragePath: string;
  public readonly version: string;
  public readonly platformData: Record<string, unknown>;

  private extensionContext: vscode.ExtensionContext;
  private disposed: boolean = false;

  constructor(options: PreviewerPlatformContextOptions) {
    const { extensionContext, debug = false } = options;

    this.extensionContext = extensionContext;

    // Initialize platform-specific implementations
    this.fileSystem = new PreviewerFileSystem();
    this.logger = new PreviewerLogger(debug);
    this.config = new PreviewerConfigStore();
    this.ui = new PreviewerUIRenderer();
    this.previewerPluginProvider = new PreviewerPluginProvider();

    // Log provider configuration (for debugging)
    this.logger.info('[PreviewerPlatformContext] Initialized with:');
    this.logger.info(`  - previewerPluginProvider: ${this.previewerPluginProvider ? 'YES' : 'NO'}`);
    this.logger.info(
      `  - visualizerPluginProvider: ${(this as any).visualizerPluginProvider ? 'YES (ERROR!)' : 'NO (correct)'}`
    );

    // Set up storage paths
    this.storagePath =
      extensionContext.storageUri?.fsPath || extensionContext.globalStorageUri.fsPath;
    this.globalStoragePath = extensionContext.globalStorageUri.fsPath;

    // Get version from package.json
    const packageJson = extensionContext.extension?.packageJSON;
    this.version = packageJson?.version || '0.0.0';

    // Store VS Code-specific platform data
    const vscodeData: PreviewerPlatformData = {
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
  public getVSCodeData(): PreviewerPlatformData {
    return this.platformData.vscode as PreviewerPlatformData;
  }

  /**
   * Dispose of platform resources
   */
  public dispose(): void {
    if (this.disposed) {
      return;
    }

    this.logger.info('Disposing PreviewerPlatformContext...');

    // Clean up resources if needed

    this.disposed = true;
    this.logger.info('PreviewerPlatformContext disposed');
  }

  /**
   * Check if context has been disposed
   */
  public isDisposed(): boolean {
    return this.disposed;
  }
}
