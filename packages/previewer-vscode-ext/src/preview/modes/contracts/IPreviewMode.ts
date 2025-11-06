/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import type {
  ExternalDependencies,
  VisualizerActionConfig,
} from 'salesforce-metadata-visualizer-core';

/**
 * Options for preview mode chrome (UI elements around preview iframe)
 *
 * These options are passed to mode implementations when wrapping
 * preview iframe with mode-specific UI elements.
 */
export interface PreviewChromeOptions {
  /** Color theme for the preview UI */
  theme: 'light' | 'dark';

  /** Display name of the component */
  componentName: string;

  /** Unique identifier of the preview plugin */
  pluginId: string;

  /** Path to the file being previewed */
  filePath: string;

  /** Extension resource URI for loading assets */
  extensionResourceUri: vscode.Uri;

  /** Preview URL to load in iframe */
  previewUrl: string;

  /** Whether to show the mode toggle button */
  enableModeToggle?: boolean;

  /** Optional custom CSS to inject */
  customCss?: string;

  /** Optional custom JavaScript to inject */
  customScripts?: string;

  /** Optional actions configuration for header/footer rendering */
  actions?: VisualizerActionConfig;

  /** Optional external dependencies required for preview content */
  externalDependencies?: ExternalDependencies;
}

/**
 * Interface that all preview mode implementations must implement
 *
 * Preview modes are responsible for:
 * - Wrapping preview iframe with mode-specific chrome (toolbars, headers, footers)
 * - Defining ViewColumn (side panel vs full-screen)
 * - Providing mode-specific styles and scripts
 * - Defining webview panel options
 */
export interface IPreviewMode {
  /**
   * Apply mode-specific chrome (UI elements) around preview iframe
   *
   * @param previewUrl URL to load in the iframe
   * @param options Configuration for chrome application
   * @returns Complete HTML document with mode-specific chrome and iframe
   */
  applyChrome(previewUrl: string, options: PreviewChromeOptions): string;

  /**
   * Get the VS Code view column for this mode
   * @returns ViewColumn indicating where the preview should appear
   */
  getViewColumn(): vscode.ViewColumn;

  /**
   * Get webview panel options for this mode
   * @returns WebviewPanelOptions with mode-specific settings
   */
  getPanelOptions(): vscode.WebviewPanelOptions;

  /**
   * Optional: Get mode-specific CSS styles
   */
  getStyles?(): string;

  /**
   * Optional: Get mode-specific JavaScript
   */
  getScripts?(): string;
}
