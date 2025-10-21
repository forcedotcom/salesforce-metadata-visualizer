/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import { IPlatformContext } from '../../abstractions';
import { IMetadataParser } from './IMetadataParser';
import { IMetadataRenderer } from './IMetadataRenderer';
import { IMetadataEditor } from './IMetadataEditor';

/**
 * Main contract for metadata visualizer plugins
 * Plugin packages implement this interface
 *
 * Now platform-agnostic - plugins receive IPlatformContext instead of VS Code context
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

/**
 * Plugin metadata information
 */
export interface PluginMetadata {
  /** Unique identifier (e.g., 'salesforce.object') */
  id: string;

  /** Display name */
  name: string;

  /** Version (semver) */
  version: string;

  /** Description */
  description?: string;

  /** Team/author */
  author: string;

  /** File patterns this plugin handles */
  filePatterns: string[];

  /** Icon for the visualizer */
  icon?: string;

  /** Tags for categorization */
  tags?: string[];

  /**
   * Priority for plugin selection when multiple plugins can handle the same file
   * Higher values = higher priority
   * Default: 0
   */
  priority?: number;
}

/**
 * Message from webview to extension
 */
export interface WebviewMessage {
  command: string;
  payload?: any;
}

/**
 * Action that can be performed on the visualization
 */
export interface VisualizerAction {
  id: string;
  label: string;
  icon?: string;
  tooltip?: string;
  handler: () => Promise<void>;
}
