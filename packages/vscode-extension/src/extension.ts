/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import * as vscode from 'vscode';
import { IMetadataApi, IMetadataVisualizer } from 'salesforce-metadata-visualizer';
import { initializeFramework, registerCommands, registerListeners } from './activation';
import { GenericEditorProvider } from './core/GenericEditorProvider';
import { PreviewManager } from './core/PreviewManager';

let previewManager: PreviewManager;
let genericEditorDisposable: vscode.Disposable | undefined;

/**
 * Extension activation entry point
 *
 * Follows the architecture from TWO_REPO_DESIGN.md
 */
export async function activate(context: vscode.ExtensionContext): Promise<IMetadataApi> {
  console.log('🚀 Salesforce Metadata Visualizer extension is now active');
  console.log(`📅 Activation time: ${new Date().toISOString()}`);

  try {
    // Initialize the framework with VS Code adapter
    const { pluginManager, engine, pluginCount } = await initializeFramework(context);

    // Create preview manager (VS Code-specific)
    previewManager = new PreviewManager(context, pluginManager);

    // Always register custom editor to control preview mode behavior
    // In Pro Code mode, it opens files as text with preview:false for permanent tabs
    // In Easy Mode, it can show custom editor UI
    if (!genericEditorDisposable) {
      const provider = new GenericEditorProvider(pluginManager);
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

    // Register commands (passing engine as per design)
    registerCommands(context, engine, pluginManager, previewManager);

    // Register event handlers (passing engine as per design)
    registerListeners(context, engine, pluginManager, previewManager);

    console.log(`✅ Loaded ${pluginCount} visualizer(s)`);

    // Log plugin details
    pluginManager.getAllPlugins().forEach((plugin) => {
      console.log(
        `  • ${plugin.metadata.name} v${plugin.metadata.version} by ${plugin.metadata.author}`
      );
    });

    // Return API for external extensions (like Einstein GPT)
    return {
      register: async (visualizer: IMetadataVisualizer) => {
        await pluginManager.register(visualizer);
        console.log(`✅ External visualizer registered: ${visualizer.metadata.name}`);
      },
      unregister: (pluginId: string) => {
        pluginManager.unregister(pluginId);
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
}
