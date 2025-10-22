/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import * as vscode from 'vscode';
import { VisualizerActionConfig } from '../../../sdk/contracts/IMetadataVisualizer';

/**
 * Options for applying chrome around plugin content
 *
 * These options are passed to mode implementations when wrapping
 * plugin content with mode-specific UI elements.
 */
export interface ChromeOptions {
  /** Color theme for the visualization */
  theme: 'light' | 'dark';

  /** Display name of the plugin */
  pluginName: string;

  /** Unique identifier of the plugin */
  pluginId: string;

  /** Path to the file being visualized */
  filePath: string;

  /** Extension resource URI for loading assets */
  extensionResourceUri: vscode.Uri;

  /** Whether to show the mode toggle button */
  enableModeToggle: boolean;

  /** Optional custom CSS to inject */
  customCss?: string;

  /** Optional custom JavaScript to inject */
  customScripts?: string;

  /**
   * Optional actions configuration from the plugin
   * Used to render dynamic headers and footers
   */
  actions?: VisualizerActionConfig;
}
