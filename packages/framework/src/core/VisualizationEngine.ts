/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import { IPlatformContext } from '../abstractions';
import { PluginManager } from './PluginManager';

/**
 * Main visualization engine
 *
 * Orchestrates the visualization process using registered plugins.
 * This is the main entry point for generating visualizations.
 *
 * @example
 * ```typescript
 * const context = createVSCodeContext({ extensionContext });
 * const pluginManager = new PluginManager(context);
 * const engine = new VisualizationEngine(context, pluginManager);
 *
 * // Visualize a file
 * await engine.visualize('/path/to/file.object-meta.xml');
 * ```
 */
export class VisualizationEngine {
  private context: IPlatformContext;
  private pluginManager: PluginManager;

  constructor(context: IPlatformContext, pluginManager: PluginManager) {
    this.context = context;
    this.pluginManager = pluginManager;
    this.context.logger.info('VisualizationEngine initialized');
  }

  /**
   * Visualize a metadata file
   *
   * Finds the appropriate plugin and generates visualization
   *
   * @param filePath - Path to the metadata file
   */
  async visualize(filePath: string): Promise<void> {
    const logger = this.context.logger.createChild('VisualizationEngine');
    logger.info(`Visualizing: ${filePath}`);

    // Find plugin that can handle this file
    const plugin = this.pluginManager.findPluginForFile(filePath);

    if (!plugin) {
      logger.warn(`No plugin found to handle: ${filePath}`);
      throw new Error(`No visualizer plugin available for file: ${filePath}`);
    }

    logger.info(`Using plugin: ${plugin.metadata.name} (${plugin.metadata.id})`);

    try {
      // Parse the metadata file
      logger.debug('Parsing metadata...');
      const data = await plugin.parser.parse(filePath);

      // Validate if validator is provided
      if (plugin.parser.validate) {
        const validation = plugin.parser.validate(data);
        if (!validation.valid) {
          logger.warn('Validation errors found:', validation.errors);
        }
        if (validation.warnings && validation.warnings.length > 0) {
          logger.debug('Validation warnings:', validation.warnings);
        }
      }

      // Platform-specific rendering will be handled by the platform adapter
      // For now, we just ensure the data is parsed and validated
      logger.success('Metadata parsed and validated successfully');

      // TODO: Platform-specific visualization rendering
      // This will be implemented by platform adapters (e.g., VSCodeVisualizationEngine)
      // that extend this base class
    } catch (error) {
      logger.error(`Failed to visualize ${filePath}:`, error);
      throw error;
    }
  }

  /**
   * Check if a file can be visualized
   */
  canVisualize(filePath: string): boolean {
    return this.pluginManager.isSupportedFile(filePath);
  }

  /**
   * Get supported file patterns
   */
  getSupportedFilePatterns(): string[] {
    return this.pluginManager.getSupportedFilePatterns();
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    this.context.logger.info('VisualizationEngine disposed');
  }
}
