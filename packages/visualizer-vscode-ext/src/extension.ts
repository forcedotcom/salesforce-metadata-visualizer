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
import { CoreExtensionService } from './services/CoreExtensionService';
import { VSCodeTelemetryProvider } from './telemetry/VSCodeTelemetryProvider';
import { ViewModeDecorator } from './telemetry/decorators';

let visualizationEngine: VSCodeVisualizationEngine;
let pluginManager: PluginManager;
let genericEditorDisposable: vscode.Disposable | undefined;
let telemetryProvider: VSCodeTelemetryProvider;
let viewModeDecorator: ViewModeDecorator;

/**
 * Extension activation entry point
 */
export async function activate(context: vscode.ExtensionContext): Promise<IMetadataApi> {
  console.log('🚀 Salesforce Metadata Visualizer extension is now active');
  console.log(`📅 Activation time: ${new Date().toISOString()}`);

  // Start high-resolution timer for activation performance tracking
  const extensionHRStart = process.hrtime();

  try {
    // STEP 1: Check if Core Extension is available
    const coreExtension = vscode.extensions.getExtension('salesforce.salesforcedx-vscode-core');
    console.log('[Extension] 🔍 Checking Core Extension availability...');
    console.log('[Extension] Core Extension found:', !!coreExtension);
    if (!coreExtension) {
      console.warn(
        '\n⚠️  WARNING: Core Extension (salesforce.salesforcedx-vscode-core) not found!\n' +
          '   Telemetry will be DISABLED.\n' +
          '   To enable telemetry:\n' +
          '   1. In Extension Development Host, press Cmd+Shift+X\n' +
          '   2. Search: "Salesforce Extension Pack"\n' +
          '   3. Click Install\n' +
          '   4. Reload the window (Cmd+R)\n'
      );
      // Use NoOp telemetry provider as fallback
      telemetryProvider = new (
        await import('salesforce-metadata-visualizer-core')
      ).NoOpTelemetryProvider();
    } else {
      // STEP 1: Load Core Extension dependencies
      console.log('[Extension] Loading Core Extension dependencies...');
      await CoreExtensionService.loadDependencies(context);
      console.log('[Extension] ✅ Core Extension dependencies loaded');

      // STEP 2: Initialize telemetry provider
      telemetryProvider = new VSCodeTelemetryProvider();
      console.log('[Extension] ✅ Telemetry provider initialized');
    }

    // STEP 3: Initialize the framework with telemetry
    const {
      engine,
      pluginCount,
      viewModeDecorator: decorator,
    } = await initializeFramework(context, telemetryProvider);

    // Store references for use throughout extension
    viewModeDecorator = decorator;

    visualizationEngine = engine;
    pluginManager = engine['pluginManager']; // Access via property (PluginManager is private in VisualizationEngine)

    // STEP 4: Always register custom editor to control preview mode behavior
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

    // STEP 5: Register commands with telemetry (using VSCodeVisualizationEngine)
    registerCommands(context, visualizationEngine, telemetryProvider, viewModeDecorator);

    // STEP 6: Register event handlers (using VSCodeVisualizationEngine)
    registerListeners(context, visualizationEngine);

    console.log(`✅ Loaded ${pluginCount} visualizer(s)`);

    // Log plugin details
    pluginManager.getAllVisualizerPlugins().forEach((plugin) => {
      console.log(
        `  • ${plugin.metadata.name} v${plugin.metadata.version} by ${plugin.metadata.author}`
      );
    });

    // STEP 7: Send extension activation telemetry
    const telemetryService = CoreExtensionService.getTelemetryService();
    telemetryService.sendExtensionActivationEvent(extensionHRStart);
    console.log('[Extension] Activation telemetry sent');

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

    // Check if this is a Core Extension issue
    const errorMsg = error instanceof Error ? error.message : String(error);
    if (errorMsg.includes('Core Extension') || errorMsg.includes('TelemetryService')) {
      console.error(
        '\n⚠️  TELEMETRY ERROR: Core Extension not available\n' +
          '   Extension will continue to work, but telemetry is disabled.\n' +
          '   See console warnings above for installation instructions.\n'
      );
      // Don't block activation for telemetry issues
      // Continue with NoOp telemetry
      telemetryProvider = new (
        await import('salesforce-metadata-visualizer-core')
      ).NoOpTelemetryProvider();

      // Re-initialize framework with NoOp telemetry
      const {
        engine,
        pluginCount,
        viewModeDecorator: decorator,
      } = await initializeFramework(context, telemetryProvider);
      visualizationEngine = engine;
      pluginManager = engine['pluginManager'];
      viewModeDecorator = decorator;

      // Continue with rest of activation...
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

      registerCommands(context, visualizationEngine, telemetryProvider, viewModeDecorator);
      registerListeners(context, visualizationEngine);

      console.log(`✅ Loaded ${pluginCount} visualizer(s) (telemetry disabled)`);
      pluginManager.getAllVisualizerPlugins().forEach((plugin) => {
        console.log(
          `  • ${plugin.metadata.name} v${plugin.metadata.version} by ${plugin.metadata.author}`
        );
      });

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
    }

    // Send error telemetry if telemetry is initialized
    if (telemetryProvider) {
      telemetryProvider.sendException('extension_activation_error', errorMsg, {
        errorType: 'activation',
      });
    }

    vscode.window.showErrorMessage(`Failed to activate Salesforce Metadata Visualizer: ${error}`);
    throw error;
  }
}

/**
 * Extension deactivation
 */
export async function deactivate() {
  console.log('Salesforce Metadata Visualizer extension is now deactivating');

  try {
    // Send deactivation telemetry
    if (telemetryProvider && telemetryProvider.isTelemetryEnabled()) {
      // Use telemetryProvider which wraps Core's service correctly
      telemetryProvider.sendEvent('extension.deactivated');
    }

    // Reset decorators
    if (viewModeDecorator) {
      viewModeDecorator.reset();
    }

    // Dispose telemetry provider (no-op for Core-based provider)
    if (telemetryProvider) {
      await telemetryProvider.dispose();
    }

    console.log('✅ Salesforce Metadata Visualizer extension deactivated successfully');
  } catch (error) {
    console.error('❌ Error during deactivation:', error);
  }
}
