/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IPlatformContext, ILogger, LogLevel } from '../../abstractions';
import { IMetadataPluginBase } from '../contracts/core/IMetadataPluginBase';
import { PluginMetadata, WebviewMessage } from '../contracts/types/core';
import { VisualizerAction } from '../contracts/types/renderer';
import { IMetadataParser } from '../contracts/components/IMetadataParser';
import { ITelemetryProvider } from '../../telemetry';

/**
 * Base class implementing common functionality for all plugins
 *
 * Provides default implementations for common plugin functionality including:
 * - Lifecycle management (initialize, dispose)
 * - File pattern matching (canHandle)
 * - Message handling
 * - Action management
 * - Telemetry helper methods
 *
 * This class implements IMetadataPluginBase and can be extended by:
 * - BaseVisualizationPlugin (adds renderer requirement)
 * - BasePreviewPlugin (adds runtime requirement)
 */
export abstract class BaseMetadataPlugin<TData> implements IMetadataPluginBase<TData> {
  /**
   * Plugin metadata - must be provided by subclasses
   */
  abstract readonly metadata: PluginMetadata;

  /**
   * Parser for the metadata type - must be provided by subclasses
   */
  abstract readonly parser: IMetadataParser<TData>;

  /**
   * Logger instance - initialized in constructor, updated in initialize()
   */
  protected logger: ILogger;

  /**
   * Platform context - set during initialize()
   */
  protected context?: IPlatformContext;

  /**
   * Telemetry provider for sending plugin-specific telemetry
   * Set during initialize() if platform context provides telemetry
   */
  protected telemetryProvider?: ITelemetryProvider;

  constructor() {
    // Create a default logger - will be replaced with platform logger in initialize()
    // This matches the pattern from legacy BaseVisualizer (now removed)
    this.logger = {
      debug: console.debug.bind(console),
      info: console.info.bind(console),
      warn: console.warn.bind(console),
      error: console.error.bind(console),
      success: console.log.bind(console),
      log: console.log.bind(console),
      setLevel: () => {},
      getLevel: () => LogLevel.Info,
      createChild: (_prefix: string) => this.logger,
    } as ILogger;
  }

  /**
   * Initialize the plugin with platform context
   *
   * Override this method to add custom initialization logic.
   * Always call super.initialize(context) first.
   *
   * @param context - Platform context for accessing platform services
   */
  async initialize(context: IPlatformContext): Promise<void> {
    this.context = context;
    this.logger = context.logger.createChild(this.metadata.id);
    this.logger.info(`Initializing ${this.metadata.name} v${this.metadata.version}`);
  }

  /**
   * Dispose resources
   *
   * Override this method to clean up resources, timers, subscriptions, etc.
   * Always call super.dispose() at the end.
   */
  dispose(): void {
    this.logger.info(`Disposing ${this.metadata.name}`);
  }

  /**
   * Check if this plugin can handle the given file path
   *
   * Default implementation checks if the file path matches any of the
   * plugin's file patterns. Override for custom matching logic.
   *
   * @param filePath - Path to the file to check
   * @returns true if this plugin can handle the file
   */
  canHandle(filePath: string): boolean {
    return this.metadata.filePatterns.some((pattern) => this.matchPattern(filePath, pattern));
  }

  /**
   * Handle messages from webview
   *
   * Override this method to handle custom messages from the webview.
   * Default implementation logs the message and returns null.
   *
   * @param message - Message from webview
   * @returns Response to send back to webview (optional)
   */
  async handleMessage(message: WebviewMessage): Promise<any> {
    this.logger.debug(`Received message: ${message.command}`, message.payload);
    return null;
  }

  /**
   * Get available actions for this plugin
   *
   * Override this method to provide custom actions.
   * Default implementation returns an empty array.
   *
   * @returns Array of actions available for this plugin
   */
  getActions(): VisualizerAction[] {
    return [];
  }

  /**
   * Get platform context
   *
   * Helper method to access the platform context.
   * Throws an error if context is not initialized.
   *
   * @returns Platform context
   * @throws Error if context is not initialized
   */
  protected getContext(): IPlatformContext {
    if (!this.context) {
      throw new Error('Platform context not initialized. Make sure initialize() was called.');
    }
    return this.context;
  }

  /**
   * Match file path against pattern
   *
   * Simple pattern matching - supports exact match and suffix matching.
   * Override for more complex pattern matching.
   *
   * @param filePath - File path to match
   * @param pattern - Pattern to match against
   * @returns true if pattern matches
   */
  protected matchPattern(filePath: string, pattern: string): boolean {
    // Simple suffix matching (e.g., '-meta.xml')
    if (pattern.startsWith('*')) {
      return filePath.endsWith(pattern.slice(1));
    }
    // Exact match
    return filePath === pattern || filePath.endsWith(pattern);
  }

  /**
   * Send plugin-specific telemetry
   *
   * This helper method allows plugins to send custom telemetry events
   * for plugin-specific metrics. All events are automatically enriched with:
   * - Plugin ID
   * - Plugin name
   * - Plugin version
   *
   * @param eventName - Name of the telemetry event
   * @param properties - Optional string properties for context
   * @param measurements - Optional numeric measurements for metrics
   */
  protected sendTelemetry(
    eventName: string,
    properties?: Record<string, string>,
    measurements?: Record<string, number>
  ): void {
    // Check if telemetry provider is available
    if (!this.telemetryProvider) {
      return;
    }

    // Enrich with plugin context
    const enrichedProperties = {
      ...properties,
      pluginId: this.metadata.id,
      pluginName: this.metadata.name,
      pluginVersion: this.metadata.version,
    };

    // Send event
    this.telemetryProvider.sendEvent(eventName, enrichedProperties, measurements);
  }

  /**
   * Send plugin-specific exception telemetry
   *
   * This helper method allows plugins to send exception events for
   * plugin-specific errors. Exceptions are automatically enriched with
   * plugin context.
   *
   * @param error - Error object or error message
   * @param properties - Optional string properties for context
   */
  protected sendException(error: Error | string, properties?: Record<string, string>): void {
    // Check if telemetry provider is available
    if (!this.telemetryProvider) {
      return;
    }

    // Enrich with plugin context
    const enrichedProperties = {
      ...properties,
      pluginId: this.metadata.id,
      pluginName: this.metadata.name,
      pluginVersion: this.metadata.version,
    };

    // Extract exception name and message
    const exceptionName = error instanceof Error ? error.name : 'Error';
    const exceptionMessage = error instanceof Error ? error.message : String(error);

    // Send exception
    this.telemetryProvider.sendException(exceptionName, exceptionMessage, enrichedProperties);
  }
}
