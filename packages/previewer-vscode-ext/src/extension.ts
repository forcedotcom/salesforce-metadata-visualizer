/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { PluginManager } from 'salesforce-metadata-visualizer-core';
import { initializeFramework, registerCommands, registerListeners } from './activation';
import { PreviewModeResolver } from './preview/PreviewModeResolver';
import { VSCodePreviewEngine } from './preview/VSCodePreviewEngine';
import { PreviewerTreeProvider } from './explorer';

let previewEngine: VSCodePreviewEngine;
let pluginManager: PluginManager;
let genericPreviewDisposable: vscode.Disposable | undefined;
let treeProvider: PreviewerTreeProvider;

/**
 * Extension activation entry point
 */
export async function activate(context: vscode.ExtensionContext): Promise<void> {
  console.log('🚀 Salesforce Metadata Previewer extension is now active');
  console.log(`📅 Activation time: ${new Date().toISOString()}`);

  try {
    // Initialize the framework with VS Code preview engine
    const { engine, pluginCount } = await initializeFramework(context);

    // Store references for use throughout extension
    previewEngine = engine;
    pluginManager = engine['pluginManager']; // Access via property

    // Register custom editor for preview mode
    if (!genericPreviewDisposable) {
      const provider = new PreviewModeResolver(pluginManager, previewEngine, context.extensionUri);
      genericPreviewDisposable = vscode.window.registerCustomEditorProvider(
        'salesforce.previewEditor',
        provider,
        {
          webviewOptions: { retainContextWhenHidden: true },
          supportsMultipleEditorsPerDocument: false,
        }
      );
      context.subscriptions.push(genericPreviewDisposable);
    }

    // Register custom explorer tree view
    treeProvider = new PreviewerTreeProvider(pluginManager);
    const treeView = vscode.window.createTreeView('salesforcePreviewerExplorer', {
      treeDataProvider: treeProvider,
      showCollapseAll: false,
    });
    context.subscriptions.push(treeView);
    context.subscriptions.push(treeProvider);

    // Register explorer-specific commands
    const openPreviewFromExplorerCmd = vscode.commands.registerCommand(
      'salesforce-previewer.openPreviewFromExplorer',
      async (uri: vscode.Uri) => {
        try {
          await previewEngine.createPreview(uri);
        } catch (error) {
          const errorMsg = error instanceof Error ? error.message : String(error);
          vscode.window.showErrorMessage(`Failed to open preview: ${errorMsg}`);
        }
      }
    );
    context.subscriptions.push(openPreviewFromExplorerCmd);

    const refreshExplorerCmd = vscode.commands.registerCommand(
      'salesforce-previewer.refreshExplorer',
      () => {
        treeProvider.refresh();
        vscode.window.showInformationMessage('Previewer Explorer refreshed');
      }
    );
    context.subscriptions.push(refreshExplorerCmd);

    // Register commands
    registerCommands(context, previewEngine);

    // Register event handlers
    registerListeners(context, previewEngine);

    console.log(`✅ Loaded ${pluginCount} previewer plugin(s)`);

    // Log plugin details
    const previewerPlugins = pluginManager.getAllPreviewerPlugins();

    console.log(`[Previewer Extension] Previewer plugins: ${previewerPlugins.length}`);
    previewerPlugins.forEach((plugin) => {
      console.log(
        `  • ${plugin.metadata.name} v${plugin.metadata.version} by ${plugin.metadata.author} (${plugin.metadata.id})`
      );
    });
  } catch (error) {
    console.error('❌ Failed to activate extension:', error);
    vscode.window.showErrorMessage(`Failed to activate Salesforce Metadata Previewer: ${error}`);
    throw error;
  }
}

/**
 * Extension deactivation
 */
export function deactivate() {
  console.log('Salesforce Metadata Previewer extension is now deactivated');
  if (previewEngine) {
    previewEngine.dispose();
  }
  if (treeProvider) {
    treeProvider.dispose();
  }
}
