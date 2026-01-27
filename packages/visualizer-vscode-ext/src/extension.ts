/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { PluginManager } from '@salesforce/metadata-visualizer-core';
import { IVisualizationPlugin } from '@salesforce/metadata-core-sdk';
import { VisualizationInfo } from './types/VisualizationInfo';

// Re-export for external consumers
export { VisualizationInfo } from './types/VisualizationInfo';

/**
 * Metadata API for external extensions (like Agentforce Vibes / Einstein GPT)
 */
export interface IMetadataApi {
  // Plugin registration
  register(visualizer: IVisualizationPlugin): Promise<void>;
  unregister(pluginId: string): void;

  // A4D Integration: Visualization capability queries
  /** Check if a file can be visualized */
  canVisualize(filePath: string): boolean;
  /** Get all supported file patterns (e.g., ".object-meta.xml", ".flow-meta.xml") */
  getSupportedFilePatterns(): string[];
  /** Get detailed visualization info for a file */
  getVisualizationInfo(filePath: string): VisualizationInfo | null;
}
import { initializeFramework, registerCommands, registerListeners } from './activation';
import { VisualizationModeResolver } from './visualization/VisualizationModeResolver';
import { VSCodeVisualizationEngine } from './visualization/VSCodeVisualizationEngine';

let visualizationEngine: VSCodeVisualizationEngine;
let pluginManager: PluginManager;
let genericEditorDisposable: vscode.Disposable | undefined;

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
      const provider = new VisualizationModeResolver(visualizationEngine, context.extensionUri);
      genericEditorDisposable = vscode.window.registerCustomEditorProvider(
        'sf.metadata.viz.metadataEditor',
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

    // Autoload viz on startup if enabled and active metadata file in editor is visualizable
    const isAutoLoadEnabled = visualizationEngine
      .getConfig()
      .get<boolean>('autoLoadVisualization', false);
    if (isAutoLoadEnabled) {
      const activeEditor = vscode.window.activeTextEditor;
      if (activeEditor && visualizationEngine.canVisualize(activeEditor.document.fileName)) {
        // Queuing callback to trigger after extension is fully activated
        setTimeout(async () => {
          try {
            await visualizationEngine.visualizeAndRender(
              activeEditor.document.uri,
              context.extensionUri
            );
          } catch (error) {
            console.error('Failed to autoload visualization on startup:', error);
          }
        }, 100);
      }
    }

    console.log(`✅ Loaded ${pluginCount} visualizer(s)`);

    // Log plugin details
    pluginManager.getAllVisualizerPlugins().forEach((plugin) => {
      const metadata = (plugin as any).metadata;
      console.log(`  • ${metadata?.name || 'unknown'} by ${metadata?.author || 'unknown'}`);
    });

    // Return API for external extensions (like Agentforce Vibes / Einstein GPT)
    return {
      // Plugin registration
      register: async (visualizer: IVisualizationPlugin) => {
        await pluginManager.registerVisualizer(visualizer);
        const metadata = (visualizer as any).metadata;
        console.log(`✅ External visualizer registered: ${metadata?.name || 'unknown'}`);
      },
      unregister: (pluginId: string) => {
        pluginManager.unregisterVisualizer(pluginId);
        console.log(`✅ External visualizer unregistered: ${pluginId}`);
      },

      // A4D Integration: Visualization capability queries
      canVisualize: (filePath: string): boolean => {
        return visualizationEngine.canVisualize(filePath);
      },
      getSupportedFilePatterns: (): string[] => {
        return visualizationEngine.getSupportedFilePatterns();
      },
      getVisualizationInfo: (filePath: string): VisualizationInfo | null => {
        if (!visualizationEngine.canVisualize(filePath)) {
          return null;
        }
        const plugin = pluginManager.findVisualizerPluginForFile(filePath);
        if (!plugin) {
          return null;
        }
        const metadata = (plugin as any).metadata;
        return {
          available: true,
          pluginId: metadata?.id,
          pluginName: metadata?.name,
        };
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
