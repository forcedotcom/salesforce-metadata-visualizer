/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import { IPlatformContext, ILogger } from '../../abstractions';
import {
  IMetadataVisualizer,
  PluginMetadata,
  WebviewMessage,
  VisualizerAction,
} from '../contracts/IMetadataVisualizer';
import { IMetadataParser } from '../contracts/IMetadataParser';
import { IMetadataRenderer } from '../contracts/IMetadataRenderer';
import { IMetadataEditor } from '../contracts/IMetadataEditor';

/**
 * Base class for visualizers
 * Provides common functionality and reduces boilerplate for plugin developers
 *
 * Now platform-agnostic - uses IPlatformContext instead of VS Code context
 */
export abstract class BaseVisualizer<TData> implements IMetadataVisualizer<TData> {
  abstract readonly metadata: PluginMetadata;
  abstract readonly parser: IMetadataParser<TData>;
  abstract readonly renderer: IMetadataRenderer<TData>;
  readonly editor?: IMetadataEditor<TData>;

  protected logger: ILogger;
  protected context?: IPlatformContext;

  constructor() {
    // Logger will be initialized properly after platform context is provided
    // For now, create a minimal logger
    this.logger = {
      debug: console.debug.bind(console),
      info: console.info.bind(console),
      warn: console.warn.bind(console),
      error: console.error.bind(console),
      success: console.log.bind(console),
      log: console.log.bind(console),
      setLevel: () => {},
      getLevel: () => 'info' as any,
      createChild: (_prefix: string) => this.logger,
    } as ILogger;
  }

  /**
   * Initialize the plugin with platform context
   * Override this method to add custom initialization logic
   */
  async initialize(context: IPlatformContext): Promise<void> {
    this.context = context;
    // Use platform's logger with proper prefix
    this.logger = context.logger.createChild(this.metadata.id);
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
   * Get platform context
   * Useful for accessing file system, config, UI, etc.
   */
  protected getContext(): IPlatformContext {
    if (!this.context) {
      throw new Error('Platform context not initialized. Make sure initialize() was called.');
    }
    return this.context;
  }
}
