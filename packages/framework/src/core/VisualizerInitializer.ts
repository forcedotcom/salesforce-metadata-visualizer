/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

/**
 * Visualizer Initializer
 *
 * Provides high-level initialization API for the metadata visualizer framework.
 * This encapsulates the plugin loading and registration logic,
 * allowing consumers (standalone extension, Einstein GPT, etc.) to initialize
 * the framework with a single function call.
 *
 * Now platform-agnostic - accepts IPlatformContext instead of VS Code context
 *
 * @deprecated Use VisualizationEngine directly instead:
 * ```typescript
 * const pluginManager = new PluginManager(platformContext);
 * const engine = new VisualizationEngine(platformContext, pluginManager);
 * // Register plugins manually
 * ```
 */

import { IPlatformContext, NotificationSeverity } from '../abstractions';
import { PluginManager } from './PluginManager';
import { getAllPlugins } from 'salesforce-metadata-visualizer-plugins';

/**
 * Result of visualizer initialization
 */
export interface VisualizerContext {
  /** Plugin manager instance for registering and managing plugins */
  pluginManager: PluginManager;

  /** Number of visualizers registered */
  visualizerCount: number;
}

/**
 * Initialize the metadata visualizer framework
 *
 * This function handles the complete initialization flow:
 * 1. Loads bundled plugins
 * 2. Creates PluginManager
 * 3. Registers all plugins
 * 4. Creates PreviewManager
 * 5. Returns initialized context
 *
 * @param platformContext - Platform context (VS Code, Node, etc.)
 * @returns Initialized visualizer context with pluginManager and previewManager
 *
 * @example VS Code
 * ```typescript
 * import { createVSCodeContext } from 'salesforce-metadata-visualizer/adapters/vscode';
 *
 * const platformContext = createVSCodeContext({ extensionContext: context });
 * const visualizerContext = await initializeVisualizer(platformContext);
 * console.log(`Loaded ${visualizerContext.visualizerCount} visualizers`);
 * ```
 *
 * @example Node.js CLI
 * ```typescript
 * import { createNodeContext } from 'salesforce-metadata-visualizer/adapters/node';
 *
 * const platformContext = createNodeContext({ workingDir: process.cwd() });
 * const visualizerContext = await initializeVisualizer(platformContext);
 * ```
 */
export async function initializeVisualizer(
  platformContext: IPlatformContext
): Promise<VisualizerContext> {
  const logger = platformContext.logger.createChild('VisualizerInitializer');

  logger.info('Initializing metadata visualizer framework...');

  try {
    // Step 1: Load bundled plugins
    const visualizers = getAllPlugins();
    logger.info(`Loaded ${visualizers.length} bundled plugin(s)`);

    // Step 2: Create plugin manager
    const pluginManager = new PluginManager(platformContext);

    if (visualizers.length === 0) {
      logger.warn('⚠️  No visualizers found.');
      if (platformContext.ui) {
        await platformContext.ui.showNotification(
          'No metadata visualizers loaded. Check logs for details.',
          NotificationSeverity.Warning
        );
      }
    } else {
      logger.info(`Registering ${visualizers.length} visualizer(s)...`);
    }

    // Step 3: Register all visualizers
    let totalVisualizers = 0;
    for (const visualizer of visualizers) {
      await pluginManager.register(visualizer);
      logger.success(`✅ Registered: ${visualizer.metadata.name} v${visualizer.metadata.version}`);
      totalVisualizers++;
    }

    // Success!
    logger.success(`🎉 Initialization complete: ${totalVisualizers} visualizer(s) registered`);

    return {
      pluginManager,
      visualizerCount: totalVisualizers,
    };
  } catch (error) {
    logger.error('Failed to initialize visualizer framework:', error);
    if (platformContext.ui) {
      await platformContext.ui.showNotification(
        `Failed to initialize metadata visualizers: ${error}`,
        NotificationSeverity.Error
      );
    }
    throw error;
  }
}
