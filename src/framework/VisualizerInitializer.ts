/**
 * Visualizer Initializer
 * 
 * Provides high-level initialization API for the metadata visualizer framework.
 * This encapsulates the plugin discovery, loading, and registration logic,
 * allowing consumers (standalone extension, Einstein GPT, etc.) to initialize
 * the framework with a single function call.
 *
 */

import * as vscode from 'vscode';
import { PluginManager } from './PluginManager';
import { PreviewManager } from './PreviewManager';
import { PluginDiscovery } from './PluginDiscovery';
import { Logger } from '../sdk/utils/logger';
import { IMetadataService } from '../sdk/services/IMetadataService';
import { MetadataServiceFactory } from '../services/metadata/MetadataServiceFactory';

/**
 * Result of visualizer initialization
 */
export interface VisualizerContext {
  /** Plugin manager instance for registering and managing plugins */
  pluginManager: PluginManager;
  
  /** Preview manager instance for showing visualizations */
  previewManager: PreviewManager;
  
  /** Metadata service for accessing Salesforce org metadata */
  metadataService: IMetadataService;
  
  /** Number of plugins loaded */
  pluginCount: number;
  
  /** Number of visualizers registered */
  visualizerCount: number;
}

/**
 * Initialize the metadata visualizer framework
 * 
 * This function handles the complete initialization flow:
 * 1. Creates PluginManager
 * 2. Discovers plugins via PluginDiscovery
 * 3. Loads and registers all visualizers
 * 4. Creates PreviewManager
 * 5. Returns initialized context
 * 
 * @param context - VS Code extension context
 * @returns Initialized visualizer context with pluginManager and previewManager
 * 
 * @example
 * ```typescript
 * // In standalone extension
 * const visualizerContext = await initializeVisualizer(context);
 * 
 * // In Einstein GPT
 * const { pluginManager, previewManager } = await initializeVisualizer(context);
 * ```
 */
export async function initializeVisualizer(
  context: vscode.ExtensionContext
): Promise<VisualizerContext> {
  const logger = new Logger('VisualizerInitializer');
  
  logger.info('Initializing metadata visualizer framework...');
  
  try {
    // Step 1: Initialize metadata service
    const metadataService = await MetadataServiceFactory.create(context);
    const backendType = metadataService.getBackendType();
    const isAvailable = await metadataService.isAvailable();
    logger.info(`Metadata Service: ${backendType} (${isAvailable ? 'available' : 'unavailable'})`);
    
    // Step 2: Create plugin manager
    const pluginManager = new PluginManager(context);
    
    // Step 3: Discover plugins
    const discovery = new PluginDiscovery();
    const discoveredPlugins = await discovery.discoverAll(context);
    
    if (discoveredPlugins.length === 0) {
      logger.warn('⚠️  No visualizer plugins found.');
      logger.info('Make sure sf-metadata-viz-plugin is installed and built.');
      vscode.window.showWarningMessage(
        'No metadata visualizer plugins found. Check Output panel for details.'
      );
    } else {
      logger.info(`Found ${discoveredPlugins.length} plugin package(s) to load`);
    }
    
    // Step 4: Load and register visualizers from each plugin
    let totalVisualizers = 0;
    for (const plugin of discoveredPlugins) {
      const visualizers = await discovery.loadPlugin(plugin);
      
      for (const visualizer of visualizers) {
        await pluginManager.register(visualizer, plugin.source);
        logger.success(`✅ Registered: ${visualizer.metadata.name} v${visualizer.metadata.version}`);
        totalVisualizers++;
      }
    }
    
    // Step 5: Create preview manager with metadata service
    const previewManager = new PreviewManager(context, pluginManager, metadataService);
    
    // Success!
    logger.success(`🎉 Initialization complete: ${totalVisualizers} visualizer(s) from ${discoveredPlugins.length} plugin(s)`);
    
    return {
      pluginManager,
      previewManager,
      metadataService,
      pluginCount: discoveredPlugins.length,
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

