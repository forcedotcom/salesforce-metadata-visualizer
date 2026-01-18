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
  REACT_UI_DIR_NAME,
  ILogger,
} from '@salesforce/metadata-core-sdk';
import { PluginManager } from './PluginManager.js';
import { VersionInfoService } from './VersionInfoService.js';
import { HtmlVizGenerator } from './HtmlVizGenerator.js';

function sanitizeMessage(message: string): string {
  return message
    .replace(/([A-Za-z]:)?[\\/][^\\s]+/g, '[path]')
    .replace(/\s+/g, ' ')
    .slice(0, 500);
}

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
  private logger: ILogger;
  private versionInfoService: VersionInfoService;

  constructor(context: IPlatformContext, pluginManager: PluginManager) {
    this.context = context;
    this.pluginManager = pluginManager;
    this.logger = this.context.logger.createChild('VisualizationEngine');

    // Initialize version info service
    this.versionInfoService = new VersionInfoService(context.fileSystem);

    this.logger.info('VisualizationEngine initialized');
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
    const telemetry = this.context.telemetry.createChild({ component: 'VisualizationEngine' });
    const totalStart = Date.now();
    telemetry.sendEvent('visualization.requested', {
      fileExtension: path.extname(filePath) || 'unknown',
    });
    this.logger.info(`Visualizing: ${filePath}`);

    // 1. Find plugin
    const plugin = this.pluginManager.findVisualizerPluginForFile(filePath);
    if (!plugin) {
      this.logger.warn(`No visualizer plugin found to handle: ${filePath}`);
      telemetry.sendEvent('visualization.error', {
        status: 'error',
        errorPhase: 'pluginDiscovery',
        fileExtension: path.extname(filePath) || 'unknown',
      });
      throw new Error(`No visualizer plugin available for file: ${filePath}`);
    }

    const metadata = (plugin as any).metadata;
    this.logger.info(`Using plugin: ${metadata?.name || 'unknown'} (${metadata?.id || 'unknown'})`);
    telemetry.sendEvent('visualization.started', {
      pluginId: String(metadata?.id ?? 'unknown'),
      pluginName: String(metadata?.name ?? 'unknown'),
      fileExtension: path.extname(filePath) || 'unknown',
    });

    try {
      // 2. Collect version information from project configuration
      this.logger.debug('Collecting version information...');
      const versionInfo = await this.versionInfoService.collectVersionInfo(filePath);

      // 3. Parse the metadata file (version info always provided)
      this.logger.debug('Parsing metadata...');
      const parseStart = Date.now();
      const data = await plugin.parser.parse(filePath, versionInfo);
      const parseTimeMs = Date.now() - parseStart;

      // 4. Validate if validator is provided
      let validation: ValidationResult | undefined;
      if (plugin.parser.validate) {
        this.logger.debug('Validating parsed data...');
        validation = plugin.parser.validate(data);
        if (!validation.valid && validation.errors.length > 0) {
          this.logger.error('Validation errors found:', validation.errors);
          telemetry.sendEvent(
            'visualization.rendered',
            {
              pluginId: String(metadata?.id ?? 'unknown'),
              pluginName: String(metadata?.name ?? 'unknown'),
              status: 'error',
              hasValidationErrors: 'true',
              hasValidationWarnings: String(
                Boolean(validation.warnings && validation.warnings.length > 0)
              ),
              fileExtension: path.extname(filePath) || 'unknown',
            },
            { parseTimeMs, totalTimeMs: Date.now() - totalStart }
          );
          throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
        }
        if (validation.warnings && validation.warnings.length > 0) {
          this.logger.debug('Validation warnings:', validation.warnings);
        }
      }

      // 5. Render visualization
      this.logger.debug('Rendering visualization...');
      const rendered = await this.renderVisualization(
        plugin as unknown as IVisualizationPlugin<T>,
        data,
        filePath
      );

      this.logger.success('Metadata parsed, validated, and rendered successfully');

      telemetry.sendEvent(
        'visualization.rendered',
        {
          pluginId: String(metadata?.id ?? 'unknown'),
          pluginName: String(metadata?.name ?? 'unknown'),
          status: 'success',
          hasValidationErrors: 'false',
          hasValidationWarnings: String(
            Boolean(validation?.warnings && validation.warnings.length > 0)
          ),
          fileExtension: path.extname(filePath) || 'unknown',
        },
        { parseTimeMs, totalTimeMs: Date.now() - totalStart }
      );

      // 6. Return complete result
      return {
        plugin: plugin as unknown as IVisualizationPlugin<T>,
        data: data as T,
        validation,
        filePath,
        rendered,
      };
    } catch (error) {
      this.logger.error(`Failed to visualize ${filePath}:`, error);
      const msg = sanitizeMessage(error instanceof Error ? error.message : String(error));
      telemetry.sendEvent(
        'visualization.error',
        {
          pluginId: String(metadata?.id ?? 'unknown'),
          pluginName: String(metadata?.name ?? 'unknown'),
          errorPhase: 'visualize',
          errorType: error instanceof Error ? error.name : typeof error,
          errorMessage: msg,
          fileExtension: path.extname(filePath) || 'unknown',
        },
        { totalTimeMs: Date.now() - totalStart }
      );
      telemetry.sendException('visualization.error', error, {
        pluginId: String(metadata?.id ?? 'unknown'),
        errorPhase: 'visualize',
      });
      throw error;
    }
  }

  /**
   * Render visualization
   *
   * Framework auto detects React plugins build artifacts.
   *
   * @private
   */
  private async renderVisualization<T>(
    plugin: IVisualizationPlugin<T>,
    data: T,
    filePath: string
  ): Promise<RenderedContent> {
    try {
      const pluginId = (plugin as any).metadata?.id;
      this.logger.debug(`Auto-detecting React plugin: ${pluginId}`);

      const html = await this.processReactRendering({
        pluginId,
        data,
        filePath,
      });

      return {
        html,
      };
    } catch (error) {
      this.logger.error('Error rendering visualization:', error);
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
   * Process React rendering
   *
   * Constructs React build path using base path from platform context.
   * Framework builds path: {reactBuildsBasePath}/{directoryName}/ui/
   * Note: Uses directory name (extracted from metadata ID) to match build output structure.
   */
  private async processReactRendering(params: {
    pluginId: string;
    data: any;
    filePath: string;
  }): Promise<string> {
    const { pluginId, data, filePath } = params;
    // Use pluginId directly (metadata.id matches folder name)
    const reactBuildPath = path.join(this.context.reactBuildsBasePath, pluginId, REACT_UI_DIR_NAME);

    // Validate that build directory exists
    if (!fs.existsSync(reactBuildPath)) {
      throw new Error(
        `React build directory not found for plugin "${pluginId}": ${reactBuildPath}. ` +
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

    this.logger.debug(`Resolved React build path: ${reactBuildPath}`);

    // Generate HTML using HtmlVizGenerator
    return HtmlVizGenerator.generate({
      buildDir: reactBuildPath,
      pluginId,
      data,
      filePath,
    });
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    this.logger.info('VisualizationEngine disposed');
  }
}
