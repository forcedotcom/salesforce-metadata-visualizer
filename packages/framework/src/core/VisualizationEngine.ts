/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import * as vscode from 'vscode';
import * as path from 'path';
import { IPlatformContext } from '../abstractions';
import { PluginManager } from './PluginManager';
import { IVisualizationPlugin, ValidationResult } from '../sdk';

/**
 * Result of visualization process
 */
export interface VisualizationResult<T = any> {
  /** The plugin that handled the visualization */
  plugin: IVisualizationPlugin<T>;
  /** Previous content of the file */
  oldData: T | null;
  /** Parsed metadata data */
  data: T;
  /** Validation result (if validation was performed) */
  validation?: ValidationResult;
  /** File path that was visualized */
  filePath: string;
}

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
 * const result = await engine.visualize('/path/to/file.object-meta.xml');
 * console.log(result.plugin.metadata.name, result.data);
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
   * Finds the appropriate plugin, parses, and validates metadata.
   * Returns the result for platform-specific rendering.
   *
   * @param filePath - Path to the metadata file
   * @returns Visualization result with parsed data and plugin info
   */
  async visualize<T = any>(filePath: string, oldData: T): Promise<VisualizationResult<T>> {
    const logger = this.context.logger.createChild('VisualizationEngine');
    logger.info(`Visualizing: ${filePath}`);

    // Find visualizer plugin that can handle this file
    const plugin = this.pluginManager.findVisualizerPluginForFile(filePath);

    if (!plugin) {
      logger.warn(`No visualizer plugin found to handle: ${filePath}`);
      throw new Error(`No visualizer plugin available for file: ${filePath}`);
    }

    logger.info(`Using plugin: ${plugin.metadata.name} (${plugin.metadata.id})`);

    try {
      // Parse the metadata file
      logger.debug('Parsing metadata...');
      const data = await plugin.parser.parse(filePath);

      // Validate if validator is provided
      let validation: ValidationResult | undefined;
      if (plugin.parser.validate) {
        validation = plugin.parser.validate(data);
        if (!validation.valid) {
          logger.warn('Validation errors found:', validation.errors);
        }
        if (validation.warnings && validation.warnings.length > 0) {
          logger.debug('Validation warnings:', validation.warnings);
        }
      }

      logger.success('Metadata parsed and validated successfully');

      // Return result for platform-specific rendering
      return {
        plugin,
        oldData,
        data: data as T,
        validation,
        filePath,
      };
    } catch (error) {
      logger.error(`Failed to visualize ${filePath}:`, error);
      throw error;
    }
  }

  isDocumentDirty(filePath: string): boolean {
    // Find visualizer plugin that can handle this file
    const plugin = this.pluginManager.findVisualizerPluginForFile(filePath);

    if (plugin?.parser.checkDirty) {
      return plugin?.parser.checkDirty(filePath);
    }

    const normalizedTargetPath = path.normalize(filePath);

    for (const document of vscode.workspace.textDocuments) {
      const documentPath = path.normalize(document.fileName);

      if (documentPath === normalizedTargetPath && document.isDirty) {
        return true;
      }
    }

    return false;
  }

  /**
   * Check if a file can be visualized
   */
  canVisualize(filePath: string): boolean {
    return this.pluginManager.isSupportedFileForVisualization(filePath);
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
