/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import * as vscode from 'vscode';
import { PluginManager, VisualizationEngine } from 'salesforce-metadata-visualizer';
import { getAllPlugins } from 'salesforce-metadata-visualizer-plugins';
import { createVSCodeContext } from '../adapters/vscode'; // ← Local adapter!

/**
 * Result of framework initialization
 */
export interface FrameworkContext {
  pluginManager: PluginManager;
  engine: VisualizationEngine;
  pluginCount: number;
}

/**
 * Initialize the visualizer framework with VS Code adapter
 */
export async function initializeFramework(
  context: vscode.ExtensionContext
): Promise<FrameworkContext> {
  // 1. Create platform context using VS Code adapter
  const platformContext = createVSCodeContext({
    extensionContext: context,
    debug: false,
  });

  // 2. Initialize framework
  const pluginManager = new PluginManager(platformContext);
  const engine = new VisualizationEngine(platformContext, pluginManager);

  // 3. Register plugins
  const plugins = getAllPlugins();
  let pluginCount = 0;

  for (const plugin of plugins) {
    await pluginManager.register(plugin);
    pluginCount++;
  }

  platformContext.logger.success(`✅ Framework initialized with ${pluginCount} plugin(s)`);

  return {
    pluginManager,
    engine,
    pluginCount,
  };
}
