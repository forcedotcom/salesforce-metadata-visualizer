/**
 * Visualizer Initializer
 * 
 * Provides high-level initialization API for the metadata visualizer framework.
 * This encapsulates the plugin loading and registration logic,
 * allowing consumers (standalone extension, Einstein GPT, etc.) to initialize
 * the framework with a single function call.
 *
 */

import * as vscode from 'vscode';
import { PluginManager } from './PluginManager';
import { PreviewManager } from './PreviewManager';
import { Logger } from '../sdk/utils/logger';
import { IMetadataVisualizer } from '../sdk/contracts/IMetadataVisualizer';

/**
 * Result of visualizer initialization
 */
export interface VisualizerContext {
  /** Plugin manager instance for registering and managing plugins */
  pluginManager: PluginManager;
  
  /** Preview manager instance for showing visualizations */
  previewManager: PreviewManager;
  
  /** Number of visualizers registered */
  visualizerCount: number;
}

/**
 * Initialize the metadata visualizer framework
 * 
 * This function handles the complete initialization flow:
 * 1. Creates PluginManager
 * 2. Registers all provided visualizers (statically imported)
 * 3. Creates PreviewManager
 * 4. Returns initialized context
 * 
 * @param context - VS Code extension context
 * @param visualizers - Array of visualizer instances to register
 * @returns Initialized visualizer context with pluginManager and previewManager
 * 
 * @example
 * ```typescript
 * // In extension
 * import { getAllVisualizers } from 'salesforce-metadata-visualizer-plugins';
 * 
 * const visualizers = getAllVisualizers();
 * const visualizerContext = await initializeVisualizer(context, visualizers);
 * ```
 */
export async function initializeVisualizer(
  context: vscode.ExtensionContext,
  visualizers: IMetadataVisualizer[]
): Promise<VisualizerContext> {
  const logger = new Logger('VisualizerInitializer');
  
  logger.info('Initializing metadata visualizer framework...');
  
  try {
    // Step 1: Create plugin manager
    const pluginManager = new PluginManager(context);
    
    if (visualizers.length === 0) {
      logger.warn('⚠️  No visualizers provided.');
      vscode.window.showWarningMessage(
        'No metadata visualizers loaded. Check Output panel for details.'
      );
    } else {
      logger.info(`Registering ${visualizers.length} visualizer(s)...`);
    }
    
    // Step 2: Register all visualizers
    let totalVisualizers = 0;
    for (const visualizer of visualizers) {
      await pluginManager.register(visualizer);
      logger.success(`✅ Registered: ${visualizer.metadata.name} v${visualizer.metadata.version}`);
      totalVisualizers++;
    }
    
    // Step 3: Create preview manager
    const previewManager = new PreviewManager(context, pluginManager);
    
    // Success!
    logger.success(`🎉 Initialization complete: ${totalVisualizers} visualizer(s) registered`);
    
    return {
      pluginManager,
      previewManager,
      visualizerCount: totalVisualizers
    };
  } catch (error) {
    logger.error('Failed to initialize visualizer framework:', error);
    vscode.window.showErrorMessage(
      `Failed to initialize metadata visualizers: ${error}`
    );
    throw error;
  }
}

