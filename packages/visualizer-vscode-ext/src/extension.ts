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

let visualizationEngine: VSCodeVisualizationEngine;
let pluginManager: PluginManager;
let genericEditorDisposable: vscode.Disposable | undefined;

/**
 * Extension activation entry point
 */
export async function activate(context: vscode.ExtensionContext): Promise<IMetadataApi> {
  const activationStartTime = performance.now();
  
  console.log('🚀 Salesforce Metadata Visualizer extension is now active');
  console.log(`📅 Activation time: ${new Date().toISOString()}`);
  console.log('[PROFILER] ⏱️  Extension activation started');

  try {
    // Initialize the framework with VS Code visualization engine
    console.log('[PROFILER] ⏱️  Initializing framework...');
    const frameworkStartTime = performance.now();
    const { engine, pluginCount } = await initializeFramework(context);
    const frameworkTime = performance.now() - frameworkStartTime;
    console.log(`[PROFILER] ✅ Framework initialized in ${frameworkTime.toFixed(2)}ms`);

    // Store references for use throughout extension
    visualizationEngine = engine;
    pluginManager = engine['pluginManager']; // Access via property (PluginManager is private in VisualizationEngine)

    // Always register custom editor to control preview mode behavior
    // In Pro Code mode, it opens files as text with preview:false for permanent tabs
    // In Easy Mode, it can show custom editor UI
    console.log('[PROFILER] ⏱️  Registering custom editor provider...');
    const editorStartTime = performance.now();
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
    const editorTime = performance.now() - editorStartTime;
    console.log(`[PROFILER] ✅ Custom editor registered in ${editorTime.toFixed(2)}ms`);

    // Register commands (using VSCodeVisualizationEngine)
    console.log('[PROFILER] ⏱️  Registering commands...');
    const commandsStartTime = performance.now();
    registerCommands(context, visualizationEngine);
    const commandsTime = performance.now() - commandsStartTime;
    console.log(`[PROFILER] ✅ Commands registered in ${commandsTime.toFixed(2)}ms`);

    // Register event handlers (using VSCodeVisualizationEngine)
    console.log('[PROFILER] ⏱️  Registering event listeners...');
    const listenersStartTime = performance.now();
    registerListeners(context, visualizationEngine);
    const listenersTime = performance.now() - listenersStartTime;
    console.log(`[PROFILER] ✅ Event listeners registered in ${listenersTime.toFixed(2)}ms`);

    const totalActivationTime = performance.now() - activationStartTime;

    console.log(`✅ Loaded ${pluginCount} visualizer(s)`);

    // Log plugin details
    pluginManager.getAllVisualizerPlugins().forEach((plugin) => {
      console.log(
        `  • ${plugin.metadata.name} v${plugin.metadata.version} by ${plugin.metadata.author}`
      );
    });

    // Print profiling summary
    console.log('\n============================================================');
    console.log('📊 EXTENSION ACTIVATION PROFILING SUMMARY');
    console.log('============================================================');
    console.log(`Framework Initialization:    ${frameworkTime.toFixed(2)}ms (${((frameworkTime / totalActivationTime) * 100).toFixed(1)}%)`);
    console.log(`Custom Editor Registration:  ${editorTime.toFixed(2)}ms (${((editorTime / totalActivationTime) * 100).toFixed(1)}%)`);
    console.log(`Commands Registration:       ${commandsTime.toFixed(2)}ms (${((commandsTime / totalActivationTime) * 100).toFixed(1)}%)`);
    console.log(`Event Listeners Registration: ${listenersTime.toFixed(2)}ms (${((listenersTime / totalActivationTime) * 100).toFixed(1)}%)`);
    console.log('------------------------------------------------------------');
    console.log(`TOTAL ACTIVATION TIME:       ${totalActivationTime.toFixed(2)}ms`);
    console.log(`Plugins Loaded:              ${pluginCount}`);
    console.log('============================================================\n');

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
    const totalActivationTime = performance.now() - activationStartTime;
    console.error(`❌ Failed to activate extension after ${totalActivationTime.toFixed(2)}ms:`, error);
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
