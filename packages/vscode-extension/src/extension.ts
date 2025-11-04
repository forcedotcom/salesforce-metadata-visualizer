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
} from '@salesforce-metadata-viz/core';
import { initializeFramework, registerCommands, registerListeners } from './activation';
import { GenericEditorProvider } from './visualization/GenericEditorProvider';
import { VSCodeVisualizationEngine } from './visualization/VSCodeVisualizationEngine';
import { VSCodePluginProvider } from './adapters/VSCodePluginProvider';
import { PluginInstaller } from './utils/PluginInstaller';
import { InstallationManager } from './utils/InstallationManager';

let visualizationEngine: VSCodeVisualizationEngine;
let pluginManager: PluginManager;
let genericEditorDisposable: vscode.Disposable | undefined;

/**
 * Extension activation entry point
 */
export async function activate(context: vscode.ExtensionContext): Promise<IMetadataApi> {
  try {
    console.log('🚀 Activating Salesforce Metadata Visualizer...');

    // Phase 1: Install core dependencies first
    await installCoreDependencies(context);

    // Initialize the framework with VS Code visualization engine
    const { engine } = await initializeFramework(context);

    // Store references for use throughout extension
    visualizationEngine = engine;
    pluginManager = engine['pluginManager']; // Access via property (PluginManager is private in VisualizationEngine)

    // Phase 2: Install plugins in the background (don't block activation)
    installPluginsInBackground(context);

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
  // Clean up resources if needed
}

/**
 * Phase 1: Install core dependencies during activation
 */
async function installCoreDependencies(context: vscode.ExtensionContext): Promise<void> {
  try {
    console.log('📦 Installing core dependencies...');

    const pluginInstaller = PluginInstaller.getInstance(context);
    const installationManager = InstallationManager.getInstance();

    // Install core framework dependency
    const coreInstallation = await installationManager.registerInstallation(
      '@salesforce-metadata-viz/core',
      async () => {
        // Create a mock plugin info for the core package
        const corePluginInfo = {
          id: 'core',
          name: 'Core Framework',
          package: '@salesforce-metadata-viz/core',
          version: '1.0.1',
          description: 'Core framework',
          filePatterns: [],
          author: 'Salesforce',
          exportName: 'default'
        };

        const result = await pluginInstaller.installPlugin(corePluginInfo);
        return result.success;
      }
    );

    if (!coreInstallation) {
      throw new Error('Failed to install core framework dependency');
    }

    console.log('✅ Core dependencies installed successfully');
  } catch (error) {
    console.error('❌ Failed to install core dependencies:', error);
    // Don't throw here - let extension continue but warn user
    vscode.window.showErrorMessage(
      'Failed to install core dependencies. Extension functionality may be limited.'
    );
  }
}

/**
 * Phase 2: Install plugins in background without blocking activation
 */
async function installPluginsInBackground(context: vscode.ExtensionContext): Promise<void> {
  try {
    console.log('📦 Starting background plugin installation...');

    // Get the plugin provider
    const pluginProvider = new VSCodePluginProvider(context);

    // Install all plugins (they will use InstallationManager internally)
    await pluginProvider.installAllPlugins();

    console.log('✅ Background plugin installation completed');

  } catch (error) {
    console.error('❌ Background plugin installation failed:', error);

    // Show error notification but don't block the extension
    vscode.window.showWarningMessage(
      'Some visualization plugins failed to install. Features may be limited.',
      'Retry Installation'
    ).then(selection => {
      if (selection === 'Retry Installation') {
        installPluginsInBackground(context);
      }
    });
  }
}
