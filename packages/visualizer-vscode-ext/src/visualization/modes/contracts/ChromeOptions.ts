/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import * as vscode from 'vscode';
import type { ExternalDependencies } from 'salesforce-metadata-visualizer-core';

/**
 * Visualizer action configuration (legacy - no longer used)
 * @deprecated Actions are now handled by plugins directly
 */
export interface VisualizerActionConfig {
  headerActions?: Array<{
    id: string;
    label: string;
    icon?: string;
    tooltip?: string;
    variant?: string;
    visibleInModes?: string[];
    placement?: string;
    handler?: (context: any) => Promise<void>;
  }>;
  footerActions?: Array<{
    id: string;
    label: string;
    icon?: string;
    tooltip?: string;
    variant?: string;
    visibleInModes?: string[];
    placement?: string;
    handler?: (context: any) => Promise<void>;
  }>;
}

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

  /** Optional actions configuration for header/footer rendering */
  actions?: VisualizerActionConfig;

  /** Optional external dependencies required for plugin content */
  externalDependencies?: ExternalDependencies;
}
