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
import { VisualizerConfigStore } from './utils/VisualizerConfigStore';
import { WebviewHost } from './visualization/webview/WebviewHost';

let visualizationEngine: VSCodeVisualizationEngine;
let pluginManager: PluginManager;
let genericEditorDisposable: vscode.Disposable | undefined;
let telemetry: ITelemetry | undefined;

/**
 * Extension activation entry point
 */
export async function activate(context: vscode.ExtensionContext): Promise<IMetadataApi> {
  console.log('🚀 Salesforce Metadata Visualizer extension is now active');
  console.log(`📅 Activation time: ${new Date().toISOString()}`);

  const hrstart = process.hrtime();

  // Initialize config store with extension context
  VisualizerConfigStore.initialize(context);

  // Track loadDependencies time separately (telemetry not available yet)
  const loadDepsStart = Date.now();

  try {
    // Initialize Core extension dependencies first (needed for telemetry)
    await CoreExtensionService.loadDependencies(context);
  } catch (error) {
    console.error('❌ Failed to load Core Extension dependencies:', error);
    vscode.window.showErrorMessage(
      `Failed to activate Salesforce Metadata Visualizer: Core Extension not available. ${error}`
    );
    throw error;
  }

  const loadDepsTimeMs = Date.now() - loadDepsStart;

  telemetry = new VSCodeTelemetryProvider({
    extensionName: context.extension.packageJSON?.name ?? 'unknown',
  });
  WebviewHost.setTelemetry(telemetry);

  // Use span for activation timing
  const activationSpan = telemetry.startSpan('extension.activate', {
    extensionName: context.extension.packageJSON?.name ?? 'unknown',
  });

  try {
    // Record loadDependencies time as an attribute (captured before span started)
    activationSpan.setAttribute('loadDepsTimeMs', loadDepsTimeMs);

    // Initialize the framework with VS Code visualization engine
    const { engine, pluginCount } = await initializeFramework(context, telemetry);
    activationSpan.setAttribute('pluginCount', pluginCount);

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

    // Send settings snapshot (captures user's current configuration)
    sendSettingsSnapshot(telemetry, visualizationEngine);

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
        const fileName = activeEditor.document.fileName;
        const dotIndex = fileName.lastIndexOf('.');
        const fileExtension = dotIndex >= 0 ? fileName.slice(dotIndex) : 'unknown';
        // Queuing callback to trigger after extension is fully activated
        setTimeout(async () => {
          try {
            await telemetry!.withSpan(
              'command.autoload_startup',
              async () => {
                await visualizationEngine.visualizeAndRender(
                  activeEditor.document.uri,
                  context.extensionUri
                );
              },
              {
                trigger: 'startup',
                fileExtension,
              }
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

    // Send standard activation event via Core telemetry
    CoreExtensionService.getTelemetryService().sendExtensionActivationEvent(hrstart);

    // Return API for external extensions (like Einstein GPT)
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
    activationSpan.recordError(error);
    telemetry?.sendException('extension.activation_failed', error, {
      phase: 'activate',
    });
    throw error;
  } finally {
    activationSpan.end();
  }
}

/**
 * Extension deactivation
 */
export function deactivate() {
  if (CoreExtensionService.isInitialized()) {
    try {
      CoreExtensionService.getTelemetryService().sendExtensionDeactivationEvent();
    } catch {
      // Best-effort: Core extension may already be deactivated
    }
  }
  void telemetry?.dispose();
}

/**
 * Send a one-time snapshot of all visualizer settings on activation.
 * Allows product to measure adoption rates of features like auto-open (sync vs decoupled mode).
 */
function sendSettingsSnapshot(telemetry: ITelemetry, engine: VSCodeVisualizationEngine): void {
  try {
    const autoLoadVisualization = engine.getConfig().get<boolean>('autoLoadVisualization', false);

    telemetry.sendEvent('settings.snapshot', {
      autoLoadVisualization: String(autoLoadVisualization ?? false),
    });
  } catch (error) {
    console.error('[Telemetry] Failed to send settings snapshot:', error);
  }
}
