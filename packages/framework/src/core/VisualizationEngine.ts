/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IPlatformContext } from '../abstractions';
import { PluginManager } from './PluginManager';
import { IVisualizationPlugin, ValidationResult } from '../sdk';
import {
  ITelemetryProvider,
  NoOpTelemetryProvider,
  TelemetryEvents,
  PerformanceTimer,
} from '../telemetry';
import * as path from 'path';

/**
 * Result of visualization process with telemetry metadata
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
  /** Performance metrics (for internal use, not exposed to UI) */
  performance?: {
    parseTime: number;
    totalTime: number;
  };
}

/**
 * Main visualization engine with telemetry tracking
 *
 * Orchestrates the visualization process using registered plugins.
 * This is the main entry point for generating visualizations.
 *
 * @example
 * ```typescript
 * const context = createVSCodeContext({ extensionContext });
 * const telemetryProvider = new VSCodeTelemetryProvider();
 * const pluginManager = new PluginManager(context, telemetryProvider);
 * const engine = new VisualizationEngine(context, pluginManager, telemetryProvider);
 *
 * // Visualize a file
 * const result = await engine.visualize('/path/to/file.object-meta.xml');
 * console.log(result.plugin.metadata.name, result.data);
 * ```
 */
export class VisualizationEngine {
  private context: IPlatformContext;
  private pluginManager: PluginManager;

  /**
   * Telemetry provider for tracking visualization metrics
   * Optional - defaults to NoOpTelemetryProvider if not provided
   */
  private telemetryProvider: ITelemetryProvider;

  constructor(
    context: IPlatformContext,
    pluginManager: PluginManager,
    telemetryProvider?: ITelemetryProvider
  ) {
    this.context = context;
    this.pluginManager = pluginManager;
    // Use provided telemetry provider or default to NoOp
    this.telemetryProvider = telemetryProvider ?? new NoOpTelemetryProvider();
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
  async visualize<T = any>(filePath: string): Promise<VisualizationResult<T>> {
    const logger = this.context.logger.createChild('VisualizationEngine');
    logger.info(`Visualizing: ${filePath}`);

    // Start overall timer for total visualization time
    const totalTimer = new PerformanceTimer('visualization_total');

    // Extract file extension for telemetry
    const fileExtension = path.extname(filePath);

    // Send "visualization requested" telemetry
    this.telemetryProvider.sendEvent(TelemetryEvents.VISUALIZATION_REQUESTED, {
      fileExtension: fileExtension,
    });

    // Find visualizer plugin that can handle this file
    const plugin = this.pluginManager.findVisualizerPluginForFile(filePath);

    if (!plugin) {
      const errorMsg = `No visualizer plugin available for file: ${filePath}`;
      logger.warn(errorMsg);
      this.telemetryProvider.sendException(TelemetryEvents.VISUALIZATION_ERROR, errorMsg, {
        fileExtension: fileExtension,
        errorType: 'no_plugin',
        errorPhase: 'plugin_selection',
      });
      throw new Error(errorMsg);
    }

    logger.info(`Using plugin: ${plugin.metadata.name} (${plugin.metadata.id})`);

    // Extract metadata type from plugin ID or name for analytics
    const metadataType = this.extractMetadataType(plugin.metadata.id, fileExtension);

    // Send "visualization started" telemetry
    this.telemetryProvider.sendEvent(TelemetryEvents.VISUALIZATION_STARTED, {
      pluginId: plugin.metadata.id,
      pluginName: plugin.metadata.name,
      metadataType: metadataType,
      fileExtension: fileExtension,
    });

    try {
      // Parse the metadata file with performance tracking
      logger.debug('Parsing metadata...');
      const parseTimer = new PerformanceTimer('parse');
      const data = await plugin.parser.parse(filePath);
      const parseTime = parseTimer.stop();

      logger.debug(`Parse completed in ${parseTime.toFixed(2)}ms`);

      // Validate if validator is provided
      let validation: ValidationResult | undefined;
      let hasValidationErrors = false;
      let hasValidationWarnings = false;

      if (plugin.parser.validate) {
        validation = plugin.parser.validate(data);
        hasValidationErrors = !validation.valid;
        hasValidationWarnings = (validation.warnings?.length ?? 0) > 0;

        if (hasValidationErrors) {
          logger.warn('Validation errors found:', validation.errors);
        }
        if (hasValidationWarnings) {
          logger.debug('Validation warnings:', validation.warnings);
        }
      }

      logger.success('Metadata parsed and validated successfully');

      // Stop total timer
      const totalTime = totalTimer.stop();

      // Send "visualization rendered" success telemetry
      this.telemetryProvider.sendEvent(
        TelemetryEvents.VISUALIZATION_RENDERED,
        {
          pluginId: plugin.metadata.id,
          pluginName: plugin.metadata.name,
          metadataType: metadataType,
          fileExtension: fileExtension,
          status: 'success',
          hasValidationErrors: hasValidationErrors.toString(),
          hasValidationWarnings: hasValidationWarnings.toString(),
        },
        {
          parseTime: parseTime,
          totalTime: totalTime,
        }
      );

      // Return result for platform-specific rendering
      return {
        plugin,
        data: data as T,
        validation,
        filePath,
        performance: {
          parseTime,
          totalTime,
        },
      };
    } catch (error) {
      // Stop timer for error case
      const _totalTime = totalTimer.stop();
      const errorMsg = error instanceof Error ? error.message : String(error);
      logger.error(`Failed to visualize ${filePath}:`, error);

      // Send error telemetry
      this.telemetryProvider.sendException(TelemetryEvents.VISUALIZATION_ERROR, errorMsg, {
        pluginId: plugin.metadata.id,
        pluginName: plugin.metadata.name,
        metadataType: metadataType,
        fileExtension: fileExtension,
        errorType: 'processing',
        errorPhase: 'parse_or_validate',
      });

      throw error;
    }
  }

  /**
   * Extract metadata type from plugin ID or file extension
   */
  private extractMetadataType(pluginId: string, fileExtension: string): string {
    // Try to extract from plugin ID (e.g., 'salesforce.flow.visualizer' => 'flow')
    const parts = pluginId.split('.');
    if (parts.length >= 2) {
      const potentialType = parts[1];
      if (potentialType && potentialType !== 'metadata' && potentialType !== 'visualizer') {
        return potentialType;
      }
    }

    // Fallback to file extension without the dot
    return fileExtension.startsWith('.') ? fileExtension.substring(1) : fileExtension;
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
