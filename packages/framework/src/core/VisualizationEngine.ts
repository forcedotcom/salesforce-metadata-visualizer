/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IPlatformContext } from '../abstractions';
import { PluginManager } from './PluginManager';
import * as path from 'path';
// Import from core-sdk - using relative path to dist
import type {
  IVisualizationPlugin,
  ValidationResult,
  ExternalDependencies,
  PluginContext,
} from '../../../core-sdk/dist/index';

/**
 * Rendered content from plugin renderer
 */
export interface RenderedContent {
  /** Complete HTML document from renderer.render() */
  html: string;
  /** Optional external dependencies metadata for framework optimization */
  externalDependencies?: ExternalDependencies;
}

/**
 * Result of visualization process
 */
export interface VisualizationResult<T = any> {
  /** The plugin that handled the visualization */
  plugin: IVisualizationPlugin<T>;
  /** Parsed metadata data */
  data: T;
  /** Validation result (if validation was performed) */
  validation?: ValidationResult;
  /** File path that was visualized */
  filePath: string;
  /** Required: Rendered content (always present) */
  rendered: RenderedContent;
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
   * Visualize and render a metadata file
   *
   * Orchestrates the complete visualization lifecycle:
   * 1. Plugin discovery
   * 2. Parsing
   * 3. Validation
   * 4. Context creation (from IPlatformContext - simple, no factory needed)
   * 5. Rendering (all renderer hooks)
   *
   * @param filePath - Path to metadata file
   * @returns Complete visualization result with rendered content
   */
  async visualize<T = any>(filePath: string): Promise<VisualizationResult<T>> {
    const logger = this.context.logger.createChild('VisualizationEngine');
    logger.info(`Visualizing: ${filePath}`);

    // 1. Find plugin
    const plugin = this.pluginManager.findVisualizerPluginForFile(filePath);
    if (!plugin) {
      logger.warn(`No visualizer plugin found to handle: ${filePath}`);
      throw new Error(`No visualizer plugin available for file: ${filePath}`);
    }

    logger.info(`Using plugin: ${plugin.metadata.name} (${plugin.metadata.id})`);

    try {
      // 2. Parse the metadata file
      logger.debug('Parsing metadata...');
      const data = await plugin.parser.parse(filePath);

      // 3. Validate if validator is provided
      let validation: ValidationResult | undefined;
      if (plugin.parser.validate) {
        logger.debug('Validating parsed data...');
        validation = plugin.parser.validate(data);
        if (!validation.valid && validation.errors.length > 0) {
          logger.error('Validation errors found:', validation.errors);
          throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
        }
        if (validation.warnings && validation.warnings.length > 0) {
          logger.debug('Validation warnings:', validation.warnings);
        }
      }

      // 4. Create PluginContext from IPlatformContext (simple, no factory needed)
      logger.debug('Creating visualization context...');
      const pluginContext = this.createPluginContext(filePath);

      // 5. Render visualization (invoke renderer hooks)
      logger.debug('Rendering visualization...');
      const rendered = await this.renderVisualization(
        plugin as unknown as IVisualizationPlugin<T>,
        data,
        pluginContext
      );

      logger.success('Metadata parsed, validated, and rendered successfully');

      // 6. Return complete result
      return {
        plugin: plugin as unknown as IVisualizationPlugin<T>,
        data: data as T,
        validation,
        filePath,
        rendered,
      };
    } catch (error) {
      logger.error(`Failed to visualize ${filePath}:`, error);
      throw error;
    }
  }

  /**
   * Render visualization using plugin renderer
   *
   * Invokes renderer hooks:
   * 1. render() - Required - returns complete HTML document
   * 2. getExternalDependencies() - Optional - for framework optimization
   *
   * @private
   */
  private async renderVisualization<T>(
    plugin: IVisualizationPlugin<T>,
    data: T,
    context: PluginContext
  ): Promise<RenderedContent> {
    const logger = this.context.logger.createChild('VisualizationEngine.render');

    try {
      // 1. Render complete HTML (required hook)
      logger.debug('Rendering visualization HTML...');
      const html = await plugin.renderer.render(data, context);

      // 2. Get external dependencies (optional hook - for optimization)
      let externalDependencies: ExternalDependencies | undefined;
      if (plugin.renderer.getExternalDependencies) {
        logger.debug('Getting external dependencies metadata...');
        externalDependencies = plugin.renderer.getExternalDependencies();
      } else {
        logger.debug(
          'No external dependencies metadata provided, framework can parse HTML if needed'
        );
      }

      return {
        html,
        externalDependencies,
      };
    } catch (error) {
      logger.error('Error rendering visualization:', error);
      throw error;
    }
  }

  /**
   * Create PluginContext from IPlatformContext (simple helper, no factory needed)
   *
   * Uses platform data from IPlatformContext to create PluginContext.
   * This keeps the framework simple - no factory pattern needed.
   *
   * @private
   */
  private createPluginContext(filePath: string): PluginContext {
    // Get platform-specific data from IPlatformContext
    const platformData = this.context.platformData || {};

    // Get config - IConfigStore doesn't have getAll(), so we'll use an empty object for now
    // Platform implementations should provide config via platformData if needed
    const config = (platformData.config as Record<string, any>) || {};

    return {
      filePath,
      fileName: path.basename(filePath),
      config,
      platformData,
    };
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
