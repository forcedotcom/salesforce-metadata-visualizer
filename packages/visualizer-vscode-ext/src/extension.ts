/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { PluginManager } from '@salesforce/metadata-visualizer-core';
import { IVisualizationPlugin, ITelemetry, ILogger } from '@salesforce/metadata-core-sdk';
import { initializeFramework, registerCommands, registerListeners } from './activation';
import { VisualizerLogger } from './adapters/VisualizerLogger';
import { VisualizationModeResolver } from './visualization/VisualizationModeResolver';
import { VSCodeVisualizationEngine } from './visualization/VSCodeVisualizationEngine';
import { CoreExtensionService, type ExtensionPackageJson } from './services/CoreExtensionService';
import { VSCodeTelemetryProvider } from './telemetry/VSCodeTelemetryProvider';
import { VisualizerConfigStore } from './utils/VisualizerConfigStore';
import { WebviewHost } from './visualization/webview/WebviewHost';
import { VisualizationMode } from './types/VisualizationMode';

/**
 * Metadata API for external extensions (like Einstein GPT)
 */
export interface IMetadataApi {
  register(visualizer: IVisualizationPlugin): Promise<void>;
  unregister(pluginId: string): void;
}

let visualizationEngine: VSCodeVisualizationEngine;
let pluginManager: PluginManager;
let genericEditorDisposable: vscode.Disposable | undefined;
let telemetry: ITelemetry | undefined;

/**
 * Extension activation entry point
 */
export async function activate(context: vscode.ExtensionContext): Promise<IMetadataApi> {
  // Initialize config store first (needed to read settings)
  VisualizerConfigStore.initialize(context);

  // Create logger early so all activation code can use it
  const configStore = new VisualizerConfigStore();
  const advancedConfig = configStore.get<Record<string, unknown>>('advanced', {}) ?? {};
  const debugEnabled = (advancedConfig.enableDebugLogging as boolean) ?? false;
  const logger: ILogger = new VisualizerLogger(debugEnabled);

  VisualizerConfigStore.setLogger(logger);

  logger.info('🚀 Metadata Visualizer extension is now active');
  logger.debug(`📅 Activation time: ${new Date().toISOString()}`);

  const hrstart = process.hrtime();

  // Track loadDependencies time separately (telemetry not available yet)
  const loadDepsStart = Date.now();

  // Initialize Core extension dependencies first (needed for telemetry)
  CoreExtensionService.setLogger(logger);
  await CoreExtensionService.loadDependencies(context);

  const loadDepsTimeMs = Date.now() - loadDepsStart;

  const packageJson = context.extension.packageJSON as ExtensionPackageJson;
  const extensionName = typeof packageJson.name === 'string' ? packageJson.name : 'unknown';

  telemetry = new VSCodeTelemetryProvider({
    defaultProps: { extensionName },
    logger,
  });
  WebviewHost.setTelemetry(telemetry);

  // Use span for activation timing
  const activationSpan = telemetry.startSpan('extension.activate', {
    extensionName,
  });

  try {
    // Record loadDependencies time as an attribute (captured before span started)
    activationSpan.setAttribute('loadDepsTimeMs', loadDepsTimeMs);

    // Initialize the framework with VS Code visualization engine
    const { engine, pluginCount } = await initializeFramework(context, telemetry);
    activationSpan.setAttribute('pluginCount', pluginCount);

    // Store references for use throughout extension
    visualizationEngine = engine;
    pluginManager = engine.getPluginManager();

    // Always register custom editor to control preview mode behavior
    // In Pro Code mode, it opens files as text with preview:false for permanent tabs
    // In Easy Mode, it can show custom editor UI
    if (!genericEditorDisposable) {
      const provider = new VisualizationModeResolver(visualizationEngine, context.extensionUri);
      try {
        genericEditorDisposable = vscode.window.registerCustomEditorProvider(
          'sf.metadata.viz.metadataEditor',
          provider,
          {
            webviewOptions: { retainContextWhenHidden: true },
            supportsMultipleEditorsPerDocument: false,
          }
        );
        context.subscriptions.push(genericEditorDisposable);
      } catch (error) {
        // Another extension instance (possibly with a different extension ID due to
        // package name changes across versions) may already own this viewType.
        // Continue activation — the extension works without the custom editor.
        logger.warn(
          'Custom editor provider registration failed — another extension instance may ' +
            'already own this viewType. If you have multiple versions of Metadata Visualizer ' +
            'installed, uninstall the older one.',
          error
        );
      }
    }

    // Send settings snapshot (captures user's current configuration)
    sendSettingsSnapshot(telemetry, visualizationEngine, logger);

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
        const fileExtension = visualizationEngine.getFileSystem().extname(fileName) || 'unknown';
        // Queuing callback to trigger after extension is fully activated
        setTimeout(async () => {
          try {
            await telemetry!.withSpan(
              'command.autoload_startup',
              async () => {
                await visualizationEngine.visualizeAndRender(
                  activeEditor.document.uri,
                  context.extensionUri,
                  VisualizationMode.PRO_CODE,
                  undefined,
                  'autoload'
                );
              },
              {
                trigger: 'startup',
                fileExtension,
              }
            );
          } catch (error) {
            logger.error('Failed to autoload visualization on startup:', error);
          }
        }, 100);
      }
    }

    logger.info(`✅ Loaded ${pluginCount} visualizer(s)`);

    // Log plugin details
    pluginManager.getAllVisualizerPlugins().forEach((plugin) => {
      logger.debug(`  Plugin: ${plugin.metadata.name} by ${plugin.metadata.author}`);
    });

    // Send standard activation event via Core telemetry
    CoreExtensionService.getTelemetryService().sendExtensionActivationEvent(hrstart);

    // Return API for external extensions (like Einstein GPT)
    return {
      register: async (visualizer: IVisualizationPlugin) => {
        await pluginManager.registerVisualizer(visualizer);
        const metadata = visualizer.getMetadataPluginInfo();
        logger.info(`✅ External visualizer registered: ${metadata.name}`);
      },
      unregister: (pluginId: string) => {
        pluginManager.unregisterVisualizer(pluginId);
        logger.info(`✅ External visualizer unregistered: ${pluginId}`);
      },
    } as IMetadataApi;
  } catch (error) {
    logger.error('❌ Failed to activate extension:', error);
    vscode.window.showErrorMessage(`Failed to activate Metadata Visualizer: ${error}`);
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
export function deactivate(): void {
  try {
    CoreExtensionService.getTelemetryService().sendExtensionDeactivationEvent();
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('[Metadata Visualizer] Failed to send deactivation event:', error);
  }
  visualizationEngine?.dispose();

  if (genericEditorDisposable) {
    genericEditorDisposable.dispose();
    genericEditorDisposable = undefined;
  }

  // Reset static singletons to prevent stale state on reactivation
  CoreExtensionService.reset();
  WebviewHost.reset();

  void telemetry?.dispose();
}

/**
 * Send a one-time snapshot of all visualizer settings on activation.
 * Allows product to measure adoption rates of features like auto-open (sync vs decoupled mode).
 */
function sendSettingsSnapshot(
  telemetry: ITelemetry,
  engine: VSCodeVisualizationEngine,
  logger: ILogger
): void {
  try {
    const autoLoadVisualization = engine.getConfig().get<boolean>('autoLoadVisualization', false);

    telemetry.sendEvent('settings.snapshot', {
      autoLoadVisualization: String(autoLoadVisualization ?? false),
    });
  } catch (error) {
    logger.warn('[Telemetry] Failed to send settings snapshot:', error);
  }
}
