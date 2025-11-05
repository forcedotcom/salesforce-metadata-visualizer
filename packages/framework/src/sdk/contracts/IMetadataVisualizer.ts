/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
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
  /** Unique identifier for the action */
  id: string;

  /** Display label */
  label: string;

  /** Icon (emoji or icon identifier) */
  icon?: string;

  /** Tooltip text */
  tooltip?: string;

  /** Visual variant/style of the button */
  variant?: 'primary' | 'secondary' | 'danger';

  /** Modes in which this action should be visible */
  visibleInModes?: string[]; // Using string[] to support custom modes

  /** Where to place this action */
  placement?: 'header' | 'footer';

  /**
   * Handler function called when action is triggered
   * Receives visualization context for accessing file, theme, config, etc.
   */
  handler: (context: any) => Promise<void>; // Using any for now to avoid circular deps
}

/**
 * Configuration for visualizer actions
 * Organizes actions by placement (header/footer)
 */
export interface VisualizerActionConfig {
  /** Actions to display in the header */
  headerActions: VisualizerAction[];

  /** Actions to display in the footer */
  footerActions: VisualizerAction[];
}
