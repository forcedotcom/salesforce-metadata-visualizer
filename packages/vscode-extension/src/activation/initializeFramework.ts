/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import * as vscode from 'vscode';
import { PluginManager } from 'salesforce-metadata-visualizer';
import { VSCodePlatformContext } from '../adapters';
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
 * Architecture pattern:
 * 1. Platform provides plugin instances (via VSCodePluginProvider)
 * 2. Framework loads plugins (via PluginManager.loadPlugins())
 * 3. Framework validates, initializes, and registers plugins
 *
 * This follows the platform-agnostic design where:
 * - Extension: Knows WHERE plugins come from (bundled package)
 * - Framework: Controls HOW plugins are loaded (validation, initialization, registration)
 */
export async function initializeFramework(
  context: vscode.ExtensionContext
): Promise<FrameworkContext> {
  // 1. Create platform context
  const platformContext = new VSCodePlatformContext({
    extensionContext: context,
    debug: false,
  });

  // 2. Initialize framework with VS Code engine
  const pluginManager = new PluginManager(platformContext);
  const engine = new VSCodeVisualizationEngine(platformContext, pluginManager, context);

  // 3. Framework loads plugins via platform provider
  //    Platform provides: plugin instances (VSCodePluginProvider.getPlugins())
  //    Framework handles: validation, initialization, registration, error handling
  const pluginCount = await pluginManager.loadPlugins();

  platformContext.logger.success(`✅ Framework initialized with ${pluginCount} plugin(s)`);

  return {
    engine,
    pluginCount,
  };
}
