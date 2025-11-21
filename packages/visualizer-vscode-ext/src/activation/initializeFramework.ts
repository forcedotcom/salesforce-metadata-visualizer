/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { PluginManager, ITelemetryProvider } from 'salesforce-metadata-visualizer-core';
import { VisualizerPlatformContext } from '../adapters';
import { VSCodeVisualizationEngine } from '../visualization/VSCodeVisualizationEngine';
import { ViewModeDecorator } from '../telemetry/decorators';

/**
 * Result of framework initialization with telemetry
 */
export interface FrameworkContext {
  engine: VSCodeVisualizationEngine;
  pluginCount: number;
  viewModeDecorator: ViewModeDecorator;
}

/**
 * Initialize the visualizer framework with VS Code adapter and telemetry
 *
 * @param context - VS Code extension context
 * @param telemetryProvider - Telemetry provider instance
 */
export async function initializeFramework(
  context: vscode.ExtensionContext,
  telemetryProvider: ITelemetryProvider
): Promise<FrameworkContext> {
  console.log('[initializeFramework] Creating platform context...');

  // 1. Create platform context
  const platformContext = new VisualizerPlatformContext({
    extensionContext: context,
    debug: false,
  });

  console.log('[initializeFramework] Initializing framework with telemetry...');

  // 2. Initialize framework with telemetry
  const pluginManager = new PluginManager(platformContext, telemetryProvider);
  const engine = new VSCodeVisualizationEngine(
    platformContext,
    pluginManager,
    context,
    telemetryProvider
  );

  // 3. Create and register telemetry decorators
  const viewModeDecorator = new ViewModeDecorator(telemetryProvider);
  pluginManager.registerTelemetryDecorator(viewModeDecorator);
  console.log('[initializeFramework] ViewModeDecorator registered');

  // 4. Framework loads plugins via platform provider
  //    Platform provides: plugin instances (VisualizerPluginProvider.getPlugins())
  //    Framework handles: validation, initialization, registration, error handling, telemetry
  console.log('[initializeFramework] Loading plugins...');
  const pluginCount = await pluginManager.loadPlugins();

  platformContext.logger.success(`✅ Framework initialized with ${pluginCount} plugin(s)`);

  return {
    engine,
    pluginCount,
    viewModeDecorator,
  };
}
