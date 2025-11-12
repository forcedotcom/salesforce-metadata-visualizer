/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { PluginManager } from 'salesforce-metadata-visualizer-core';
import { VisualizerPlatformContext } from '../adapters';
import { VSCodeVisualizationEngine } from '../visualization/VSCodeVisualizationEngine';

/**
 * Result of framework initialization
 */
export interface FrameworkContext {
  engine: VSCodeVisualizationEngine;
  pluginCount: number;
}

/**
 * Initialize the visualizer framework with VS Code adapter
 *
 */
export async function initializeFramework(
  context: vscode.ExtensionContext
): Promise<FrameworkContext> {
  // 1. Create platform context
  console.log('[PROFILER]   ⏱️  Creating platform context...');
  const platformStartTime = performance.now();
  const platformContext = new VisualizerPlatformContext({
    extensionContext: context,
    debug: false,
  });
  const platformTime = performance.now() - platformStartTime;
  console.log(`[PROFILER]   ✅ Platform context created in ${platformTime.toFixed(2)}ms`);

  // 2. Initialize framework with VS Code engine
  console.log('[PROFILER]   ⏱️  Creating plugin manager and visualization engine...');
  const engineStartTime = performance.now();
  const pluginManager = new PluginManager(platformContext);
  const engine = new VSCodeVisualizationEngine(platformContext, pluginManager, context);
  const engineTime = performance.now() - engineStartTime;
  console.log(`[PROFILER]   ✅ Engine created in ${engineTime.toFixed(2)}ms`);

  // 3. Framework loads plugins via platform provider
  //    Platform provides: plugin instances (VisualizerPluginProvider.getPlugins())
  //    Framework handles: validation, initialization, registration, error handling
  console.log('[PROFILER]   ⏱️  Loading plugins...');
  const pluginLoadStartTime = performance.now();
  const pluginCount = await pluginManager.loadPlugins();
  const pluginLoadTime = performance.now() - pluginLoadStartTime;
  console.log(`[PROFILER]   ✅ Loaded ${pluginCount} plugin(s) in ${pluginLoadTime.toFixed(2)}ms`);

  platformContext.logger.success(`✅ Framework initialized with ${pluginCount} plugin(s)`);

  return {
    engine,
    pluginCount,
  };
}
