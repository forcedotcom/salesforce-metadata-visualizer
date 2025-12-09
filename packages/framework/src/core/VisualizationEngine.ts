/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as path from 'path';
import * as fs from 'fs';
import {
  IPlatformContext,
  IVisualizationPlugin,
  ValidationResult,
  RenderingResult,
  HtmlVizGenerator,
  REACT_UI_DIR_NAME,
} from '@salesforce/metadata-core-sdk';
import { PluginManager } from './PluginManager';

/**
 * Rendered content
 */
export interface RenderedContent {
  /** Complete HTML document */
  html: string;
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
 */
export class VisualizationEngine {
  private context: IPlatformContext;
  protected pluginManager: PluginManager;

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
   * 5. Rendering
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

      // 4. Render visualization (invoke renderer hooks)
      logger.debug('Rendering visualization...');
      const rendered = await this.renderVisualization(
        plugin as unknown as IVisualizationPlugin<T>,
        data,
        filePath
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
   * Invokes renderer.render() which returns RenderingResult.
   * Framework processes RenderingResult to generate HTML.
   *
   * @private
   */
  private async renderVisualization<T>(
    plugin: IVisualizationPlugin<T>,
    data: T,
    filePath: string
  ): Promise<RenderedContent> {
    const logger = this.context.logger.createChild('VisualizationEngine.render');

    try {
      logger.debug('Calling plugin renderer...');
      const renderingResult: RenderingResult = await plugin.renderer.render(data, filePath);

      // Use exact pluginId from plugin.metadata.id (no extraction logic)
      const pluginId = plugin.metadata.id;

      logger.debug(
        `Processing RenderingResult: type=${renderingResult.type}, pluginId=${pluginId}`
      );

      // Framework processes RenderingResult to generate HTML
      const rendererContext: RenderingResult & {
        pluginId: string;
        data: any;
        filePath: string;
      } = {
        ...renderingResult,
        pluginId, // Framework provides pluginId
        data, // Framework always uses the parsed data provided by the Plugins' parser.
        filePath, // Framework provides filePath
      };

      const html = await this.processRendition(rendererContext);

      return {
        html,
      };
    } catch (error) {
      logger.error('Error rendering visualization:', error);
      throw error;
    }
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
   * Process RenderingResult and generate HTML
   *
   * Framework calls this after plugin returns RenderingResult.
   * Handles HTML generation. Uses React build path resolver from platform context.
   *
   * **Note**: `result.pluginId`, `result.data`, and `result.filePath` are guaranteed to be present
   * (framework fills them in before calling this method). Framework always uses its own data and filePath.
   *
   * @param result RenderingResult from plugin renderer (with pluginId/data/filePath filled in by framework)
   * @returns Complete HTML document ready for platform rendering
   */
  private async processRendition(
    result: RenderingResult & { pluginId: string; data: any; filePath: string }
  ): Promise<string> {
    const logger = this.context.logger.createChild('VisualizationEngine');
    logger.debug(`Processing rendering result: type=${result.type}, pluginId=${result.pluginId}`);

    if (result.type === 'react') {
      return this.processReactRendering(result, logger);
    } else if (result.type === 'html') {
      return this.processHtmlRendering(result, logger);
    } else {
      throw new Error(`Unsupported rendering type: ${(result as any).type}`);
    }
  }

  /**
   * Process React rendering
   *
   * Constructs React build path using base path from platform context.
   * Framework builds path: {reactBuildsBasePath}/{pluginId}/ui/
   */
  private processReactRendering(
    result: RenderingResult & { pluginId: string; data: any; filePath: string },
    logger: any
  ): string {
    // Construct full path using base path from platform context
    // Path structure: {reactBuildsBasePath}/{pluginId}/{REACT_UI_DIR_NAME}/
    const reactBuildPath = path.join(
      this.context.reactBuildsBasePath,
      result.pluginId,
      REACT_UI_DIR_NAME
    );

    // Validate that build directory exists
    if (!fs.existsSync(reactBuildPath)) {
      throw new Error(
        `React build directory not found for plugin "${result.pluginId}": ${reactBuildPath}. ` +
          `Ensure React app is built and copied to the expected location.`
      );
    }

    const indexPath = path.join(reactBuildPath, 'index.html');
    if (!fs.existsSync(indexPath)) {
      throw new Error(
        `React build index.html not found: ${indexPath}. ` +
          `Ensure React app build output includes index.html`
      );
    }

    logger.debug(`Resolved React build path: ${reactBuildPath}`);

    // Generate HTML using HtmlVizGenerator
    return HtmlVizGenerator.generate({
      buildDir: reactBuildPath,
      pluginId: result.pluginId,
      data: result.data,
      filePath: result.filePath,
    });
  }

  /**
   * Process direct HTML rendering
   */
  private processHtmlRendering(
    result: RenderingResult & { pluginId: string; data: any; filePath: string },
    logger: any
  ): string {
    if (!result.html) {
      throw new Error('HTML rendering type requires html property');
    }
    logger.debug('Using direct HTML rendering');
    return result.html;
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    this.context.logger.info('VisualizationEngine disposed');
  }
}
