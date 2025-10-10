import * as vscode from 'vscode';
import { VisualizationContext } from '../types/VisualizationContext';
import { IMetadataParser } from './IMetadataParser';
import { IVisualizationRenderer } from './IVisualizationRenderer';
import { IMetadataEditor } from './IMetadataEditor';

/**
 * Main contract for metadata visualizer plugins
 * Plugin packages implement this interface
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
  readonly renderer: IVisualizationRenderer<TData>;

  /**
   * Optional: Editor capabilities
   */
  readonly editor?: IMetadataEditor<TData>;

  /**
   * Check if this visualizer can handle the given file
   */
  canHandle(filePath: string): boolean;

  /**
   * Lifecycle: Initialize the plugin
   */
  initialize?(context: vscode.ExtensionContext): Promise<void>;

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
  
  /** Priority (higher = higher priority) */
  priority: number;
  
  /** Icon for the visualizer */
  icon?: string;
  
  /** Tags for categorization */
  tags?: string[];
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

