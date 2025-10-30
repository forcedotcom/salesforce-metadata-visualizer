/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import * as vscode from 'vscode';
import {
  IMetadataApi,
  IMetadataVisualizer,
  PluginManager,
} from 'salesforce-metadata-visualizer-core';
import { initializeFramework, registerCommands, registerListeners } from './activation';
import { GenericEditorProvider } from './visualization/GenericEditorProvider';
import { VSCodeVisualizationEngine } from './visualization/VSCodeVisualizationEngine';
import { ChunkArchiveExtractor } from './utils/ChunkArchiveExtractor';

let visualizationEngine: VSCodeVisualizationEngine;
let pluginManager: PluginManager;
let genericEditorDisposable: vscode.Disposable | undefined;

/**
 * Extension activation entry point
 */
export async function activate(context: vscode.ExtensionContext): Promise<IMetadataApi> {
  try {
    // Initialize chunk archive extractor
    ChunkArchiveExtractor.init(context.extensionPath);

    // Extract chunks from archive on first activation
    await ChunkArchiveExtractor.extractChunksOnInstall();

    // Initialize the framework with VS Code visualization engine
    const { engine } = await initializeFramework(context);

    // Store references for use throughout extension
    visualizationEngine = engine;
    pluginManager = engine['pluginManager']; // Access via property (PluginManager is private in VisualizationEngine)

    // Always register custom editor to control preview mode behavior
    // In Pro Code mode, it opens files as text with preview:false for permanent tabs
    // In Easy Mode, it can show custom editor UI
    if (!genericEditorDisposable) {
      const provider = new GenericEditorProvider(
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

    // Register commands (using VSCodeVisualizationEngine)
    registerCommands(context, visualizationEngine);

    // Register event handlers (using VSCodeVisualizationEngine)
    registerListeners(context, visualizationEngine);

    // Return API for external extensions (like Einstein GPT)
    return {
      register: async (visualizer: IMetadataVisualizer) => {
        await pluginManager.register(visualizer);
      },
      unregister: (pluginId: string) => {
        pluginManager.unregister(pluginId);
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
  // Chunks remain extracted for faster next startup
}
