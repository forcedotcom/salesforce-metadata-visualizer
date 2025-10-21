/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import * as vscode from 'vscode';
import { IPlatformContext, PlatformType } from 'salesforce-metadata-visualizer';
import { VSCodeFileSystem } from './VSCodeFileSystem';
import { VSCodeLogger } from './VSCodeLogger';
import { VSCodeConfigStore } from './VSCodeConfigStore';
import { VSCodeUIRenderer } from './VSCodeUIRenderer';

/**
 * Options for creating VS Code context
 */
export interface VSCodeContextOptions {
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
 * Create a platform context for VS Code
 *
 * This factory function creates an IPlatformContext using VS Code-specific implementations.
 *
 * @example
 * ```typescript
 * export async function activate(context: vscode.ExtensionContext) {
 *   const platformContext = createVSCodeContext({
 *     extensionContext: context,
 *     debug: false
 *   });
 *
 *   const pluginManager = new PluginManager(platformContext);
 *   const engine = new VisualizationEngine(platformContext, pluginManager);
 *   // ...
 * }
 * ```
 */
export function createVSCodeContext(options: VSCodeContextOptions): IPlatformContext {
  const { extensionContext, debug = false } = options;

  const platformData: VSCodePlatformData = {
    extensionContext,
    extensionUri: extensionContext.extensionUri,
    extensionPath: extensionContext.extensionPath,
    globalStorageUri: extensionContext.globalStorageUri,
    storageUri: extensionContext.storageUri,
    logUri: extensionContext.logUri,
  };

  // Get version from package.json
  const packageJson = extensionContext.extension?.packageJSON;
  const version = packageJson?.version || '0.0.0';

  return {
    platformType: 'vscode' as PlatformType,
    fileSystem: new VSCodeFileSystem(),
    logger: new VSCodeLogger(debug),
    config: new VSCodeConfigStore(),
    ui: new VSCodeUIRenderer(),
    storagePath: extensionContext.storageUri?.fsPath || extensionContext.globalStorageUri.fsPath,
    globalStoragePath: extensionContext.globalStorageUri.fsPath,
    version,
    platformData: {
      vscode: platformData,
    },
    dispose: () => {
      // Clean up resources if needed
    },
  };
}
