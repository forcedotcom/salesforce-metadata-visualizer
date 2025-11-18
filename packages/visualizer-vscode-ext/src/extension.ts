/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import {
  IMetadataApi,
  IVisualizationPlugin,
  PluginManager,
} from 'salesforce-metadata-visualizer-core';
import { initializeFramework, registerCommands, registerListeners } from './activation';
import { VisualizationModeResolver } from './visualization/VisualizationModeResolver';
import { VSCodeVisualizationEngine } from './visualization/VSCodeVisualizationEngine';
import { VisualizerTreeProvider } from './explorer';

let visualizationEngine: VSCodeVisualizationEngine;
let pluginManager: PluginManager;
let genericEditorDisposable: vscode.Disposable | undefined;
let treeProvider: VisualizerTreeProvider;

/**
 * Extension activation entry point
 */
export async function activate(context: vscode.ExtensionContext): Promise<IMetadataApi> {
  console.log('🚀 Salesforce Metadata Visualizer extension is now active');
  console.log(`📅 Activation time: ${new Date().toISOString()}`);

  try {
    // Initialize the framework with VS Code visualization engine
    const { engine, pluginCount } = await initializeFramework(context);

    // Store references for use throughout extension
    visualizationEngine = engine;
    pluginManager = engine['pluginManager']; // Access via property (PluginManager is private in VisualizationEngine)

    // Always register custom editor to control preview mode behavior
    // In Pro Code mode, it opens files as text with preview:false for permanent tabs
    // In Easy Mode, it can show custom editor UI
    if (!genericEditorDisposable) {
      const provider = new VisualizationModeResolver(
        pluginManager,
        visualizationEngine,
        context.extensionUri
      );
      genericEditorDisposable = vscode.window.registerCustomEditorProvider(
        'salesforce.metadataEditor',
        provider,
        {
          webviewOptions: { retainContextWhenHidden: true },
          supportsMultipleEditorsPerDocument: false,
        }
      );
      context.subscriptions.push(genericEditorDisposable);
    }

    // Register custom explorer tree view
    treeProvider = new VisualizerTreeProvider(pluginManager);
    const treeView = vscode.window.createTreeView('salesforceVisualizerExplorer', {
      treeDataProvider: treeProvider,
      showCollapseAll: true,
    });
    context.subscriptions.push(treeView);
    context.subscriptions.push(treeProvider);

    // Register explorer-specific commands
    const openVisualizationFromExplorerCmd = vscode.commands.registerCommand(
      'salesforce-metadata.openVisualizationFromExplorer',
      async (uri: vscode.Uri) => {
        try {
          await visualizationEngine.visualizeAndRender(uri, context.extensionUri);
        } catch (error) {
          const errorMsg = error instanceof Error ? error.message : String(error);
          vscode.window.showErrorMessage(`Failed to open visualization: ${errorMsg}`);
        }
      }
    );
    context.subscriptions.push(openVisualizationFromExplorerCmd);

    const refreshExplorerCmd = vscode.commands.registerCommand(
      'salesforce-metadata.refreshExplorer',
      () => {
        treeProvider.refresh();
        vscode.window.showInformationMessage('Visualizer Explorer refreshed');
      }
    );
    context.subscriptions.push(refreshExplorerCmd);

    // Register commands (using VSCodeVisualizationEngine)
    registerCommands(context, visualizationEngine);

    // Register event handlers (using VSCodeVisualizationEngine)
    registerListeners(context, visualizationEngine);

    console.log(`✅ Loaded ${pluginCount} visualizer(s)`);

    // Log plugin details
    pluginManager.getAllVisualizerPlugins().forEach((plugin) => {
      console.log(
        `  • ${plugin.metadata.name} v${plugin.metadata.version} by ${plugin.metadata.author}`
      );
    });

    // Return API for external extensions (like Einstein GPT)
    return {
      register: async (visualizer: IVisualizationPlugin) => {
        await pluginManager.registerVisualizer(visualizer);
        console.log(`✅ External visualizer registered: ${visualizer.metadata.name}`);
      },
      unregister: (pluginId: string) => {
        pluginManager.unregisterVisualizer(pluginId);
        console.log(`✅ External visualizer unregistered: ${pluginId}`);
      },
    } as IMetadataApi;
  } catch (error) {
    console.error('❌ Failed to activate extension:', error);
    vscode.window.showErrorMessage(`Failed to activate Salesforce Metadata Visualizer: ${error}`);
    throw error;
  }
}

/**
 * Extension deactivation
 */
export function deactivate() {
  console.log('Salesforce Metadata Visualizer extension is now deactivated');
  if (visualizationEngine) {
    visualizationEngine.dispose();
  }
  if (treeProvider) {
    treeProvider.dispose();
  }
}
