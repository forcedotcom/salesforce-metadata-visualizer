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

let previewEngine: VSCodePreviewEngine;
let pluginManager: PluginManager;
let genericPreviewDisposable: vscode.Disposable | undefined;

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

    // Register commands
    registerCommands(context, previewEngine);

    // Register event handlers
    registerListeners(context, previewEngine);

    console.log(`✅ Loaded ${pluginCount} previewer plugin(s)`);

    // Set up process signal handlers for cleanup on force close
    // This ensures dev servers are stopped even if deactivate() isn't called
    const cleanup = () => {
      console.log('⚠️ Process termination signal received, cleaning up...');
      if (previewEngine) {
        previewEngine.dispose();
      }
    };

    process.on('SIGTERM', cleanup);
    process.on('SIGINT', cleanup);
    process.on('SIGHUP', cleanup);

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
}
