/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import * as vscode from 'vscode';
import {
  IMetadataVisualizer,
  PluginMetadata,
  WebviewMessage,
  VisualizerAction,
} from '../contracts/IMetadataVisualizer';
import { IMetadataParser } from '../contracts/IMetadataParser';
import { IMetadataRenderer } from '../contracts/IMetadataRenderer';
import { IMetadataEditor } from '../contracts/IMetadataEditor';
import { Logger } from '../utils/logger';

/**
 * Base class for visualizers
 * Provides common functionality and reduces boilerplate for plugin developers
 */
export abstract class BaseVisualizer<TData> implements IMetadataVisualizer<TData> {
  abstract readonly metadata: PluginMetadata;
  abstract readonly parser: IMetadataParser<TData>;
  abstract readonly renderer: IMetadataRenderer<TData>;
  readonly editor?: IMetadataEditor<TData>;

  protected logger: Logger;
  protected context?: vscode.ExtensionContext;

  constructor() {
    // Logger will be initialized with proper prefix after metadata is set
    this.logger = new Logger('visualizer');
  }

  /**
   * Initialize the plugin
   * Override this method to add custom initialization logic
   */
  async initialize(context: vscode.ExtensionContext): Promise<void> {
    this.context = context;
    // Re-create logger with proper prefix now that metadata is available
    this.logger = new Logger(this.metadata.id);
    this.logger.info(`Initializing ${this.metadata.name} v${this.metadata.version}`);
  }

  /**
   * Dispose resources
   * Override this method to clean up resources
   */
  dispose(): void {
    this.logger.info(`Disposing ${this.metadata.name}`);
  }

  /**
   * Check if this visualizer can handle the given file
   * Default implementation checks file patterns
   */
  canHandle(filePath: string): boolean {
    return this.metadata.filePatterns.some((pattern) => filePath.endsWith(pattern));
  }

  /**
   * Handle messages from webview
   * Override this method to handle custom messages
   */
  async handleMessage(message: WebviewMessage): Promise<any> {
    this.logger.debug(`Received message: ${message.command}`, message.payload);
    return null;
  }

  /**
   * Get available actions
   * Override this method to provide custom actions
   */
  getActions(): VisualizerAction[] {
    return [];
  }

  /**
   * Get extension context
   * Useful for accessing extension storage, secrets, etc.
   */
  protected getContext(): vscode.ExtensionContext {
    if (!this.context) {
      throw new Error('Extension context not initialized. Make sure initialize() was called.');
    }
    return this.context;
  }
}
