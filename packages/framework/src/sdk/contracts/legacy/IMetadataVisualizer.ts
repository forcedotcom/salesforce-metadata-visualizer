/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import { IPlatformContext } from '../../../abstractions';
import { IMetadataParser } from '../components/IMetadataParser';
import { IMetadataRenderer } from '../components/IMetadataRenderer';
import { IMetadataEditor } from './IMetadataEditor';
import { PluginMetadata, WebviewMessage } from '../types/core';
import { VisualizerAction } from '../types/renderer';

/**
 * Main contract for metadata visualizer plugins
 * Plugin packages implement this interface
 *
 * Now platform-agnostic - plugins receive IPlatformContext instead of VS Code context
 *
 * @deprecated This contract will be removed in Phase 2. Use IVisualizationPlugin instead.
 */
export interface IMetadataVisualizer<TData = any> {
  /**
   * Plugin metadata
   */
  readonly metadata: PluginMetadata;

  /**
   * Parser for the metadata type
   */
  readonly parser: IMetadataParser<TData>;

  /**
   * Renderer for visualization
   */
  readonly renderer: IMetadataRenderer<TData>;

  /**
   * Optional: Editor capabilities
   */
  readonly editor?: IMetadataEditor<TData>;

  /**
   * Priority for this editor
   * - 'default': Default editor for the file type
   * - 'option': Available as an option but not default
   */
  priority?: 'default' | 'option';

  /**
   * Check if this visualizer can handle the given file
   */
  canHandle(filePath: string): boolean;

  /**
   * Lifecycle: Initialize the plugin with platform context
   *
   * The platform context provides access to file system, logging, config, and UI
   * in a platform-agnostic way.
   */
  initialize?(context: IPlatformContext): Promise<void>;

  /**
   * Lifecycle: Dispose resources
   */
  dispose?(): void;

  /**
   * Optional: Handle custom messages from webview
   */
  handleMessage?(message: WebviewMessage): Promise<any>;

  /**
   * Optional: Get available actions for this metadata type
   */
  getActions?(): VisualizerAction[];
}

// Re-export types for backward compatibility
export type { PluginMetadata, WebviewMessage } from '../types/core';
export type { VisualizerAction, VisualizerActionConfig } from '../types/renderer';
