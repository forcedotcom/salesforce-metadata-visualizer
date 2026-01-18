/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { PluginManager } from '@salesforce/metadata-visualizer-core';
import { IVisualizationPlugin, ITelemetry } from '@salesforce/metadata-core-sdk';

/**
 * Metadata API for external extensions (like Einstein GPT)
 */
export interface IMetadataApi {
  register(visualizer: IVisualizationPlugin): Promise<void>;
  unregister(pluginId: string): void;
}
import { initializeFramework, registerCommands, registerListeners } from './activation';
import { VisualizationModeResolver } from './visualization/VisualizationModeResolver';
import { VSCodeVisualizationEngine } from './visualization/VSCodeVisualizationEngine';
import { CoreExtensionService } from './services/CoreExtensionService';
import { VSCodeTelemetryProvider } from './telemetry/VSCodeTelemetryProvider';

let visualizationEngine: VSCodeVisualizationEngine;
let pluginManager: PluginManager;
let genericEditorDisposable: vscode.Disposable | undefined;
let telemetry: ITelemetry | undefined;

/**
 * Extension activation entry point
 */
export async function activate(context: vscode.ExtensionContext): Promise<IMetadataApi> {
  const activationStart = Date.now();
  console.log('🚀 Salesforce Metadata Visualizer extension is now active');
  console.log(`📅 Activation time: ${new Date().toISOString()}`);

  try {
    // Initialize Core extension dependencies (telemetry transport)
    await CoreExtensionService.loadDependencies(context);
    telemetry = new VSCodeTelemetryProvider({
      extensionName: context.extension.packageJSON?.name ?? 'unknown',
    });

    // Initialize the framework with VS Code visualization engine
    const { engine, pluginCount } = await initializeFramework(context, telemetry);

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
    registerCommands(context, visualizationEngine, telemetry);

    // Register event handlers (using VSCodeVisualizationEngine)
    registerListeners(context, visualizationEngine, telemetry);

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

    // Return API for external extensions (like Einstein GPT)
    telemetry.sendEvent(
      'extension.activated',
      { pluginCount: String(pluginCount) },
      { activationTimeMs: Date.now() - activationStart }
    );

    return {
      register: async (visualizer: IVisualizationPlugin) => {
        await pluginManager.registerVisualizer(visualizer);
        const metadata = (visualizer as any).metadata;
        console.log(`✅ External visualizer registered: ${metadata?.name || 'unknown'}`);
      },
      unregister: (pluginId: string) => {
        pluginManager.unregisterVisualizer(pluginId);
        console.log(`✅ External visualizer unregistered: ${pluginId}`);
      },
    } as IMetadataApi;
  } catch (error) {
    console.error('❌ Failed to activate extension:', error);
    vscode.window.showErrorMessage(`Failed to activate Salesforce Metadata Visualizer: ${error}`);
    telemetry?.sendException('extension.activation_failed', error, {
      phase: 'activate',
    });
    throw error;
  }
}

/**
 * Extension deactivation
 */
export function deactivate() {
  console.log('Salesforce Metadata Visualizer extension is now deactivated');
  telemetry?.sendEvent('extension.deactivated');
  void telemetry?.dispose();
}
