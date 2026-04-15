/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { PluginManager } from '@salesforce/metadata-visualizer-core';
import { ITelemetry } from '@salesforce/metadata-core-sdk';
import { VisualizerPlatformContext } from '../adapters';
import { VSCodeVisualizationEngine } from '../visualization/VSCodeVisualizationEngine';
import { VisualizerConfigStore } from '../utils/VisualizerConfigStore';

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
 * @param extensionContext - VS Code extension context (provides extensionUri)
 */
export async function initializeFramework(
  extensionContext: vscode.ExtensionContext,
  telemetry?: ITelemetry
): Promise<FrameworkContext> {
  // 1. Create platform context with VS Code resolver
  const configStore = new VisualizerConfigStore();
  // Read both config tiers
  const enabledPlugins = configStore.get<Record<string, boolean>>('enabledPlugins', {}) ?? {};
  const advancedSettings = configStore.get<Record<string, unknown>>('advanced', {}) ?? {};

  // Map user-facing display names to internal plugin IDs
  const displayNameToPluginId: Record<string, string> = {
    'Flexipages (Beta)': 'flexipage',
    'Data Model': 'schema',
  };

  const enabledPluginsByIds: Record<string, boolean> = {};
  for (const [displayName, enabled] of Object.entries(enabledPlugins ?? {})) {
    const pluginId = displayNameToPluginId[displayName];
    if (pluginId) {
      enabledPluginsByIds[pluginId] = enabled;
    }
  }

  // Merge: enabledPlugins toggles take precedence over advanced
  const pluginSettings: Record<string, unknown> = {
    ...advancedSettings,
    ...enabledPluginsByIds,
  };

  const debugEnabled = (advancedSettings.enableDebugLogging as boolean) ?? false;

  const platformContext = new VisualizerPlatformContext({
    debug: debugEnabled,
    extensionUri: extensionContext.extensionUri,
    telemetry,
    pluginSettings,
  });

  // 2. Initialize framework with VS Code engine
  const pluginManager = new PluginManager(platformContext);
  const engine = new VSCodeVisualizationEngine(platformContext, pluginManager);

  // 3. Framework loads plugins directly from plugin package
  const pluginCount = await pluginManager.loadPlugins();

  platformContext.logger.success(`✅ Framework initialized with ${pluginCount} plugin(s)`);

  return {
    engine,
    pluginCount,
  };
}
