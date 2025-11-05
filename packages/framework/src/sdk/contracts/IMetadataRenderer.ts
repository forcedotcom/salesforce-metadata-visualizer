/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: BSD-3-Clause
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 */
import { VisualizationContext } from '../types/VisualizationContext';
import { Logger } from '../utils/logger';
import { VisualizerActionConfig } from './IMetadataVisualizer';

/**
 * Contract for rendering metadata visualizations
 */
export interface IMetadataRenderer<TData> {
  readonly logger: Logger;

  /**
   * Get the body html
   */
  buildBodyHtml(data: TData, context: VisualizationContext): Promise<string>;

  /**
   * Get CSS styles for the visualization
   */
  buildStyles?(): string;

  /**
   * Get JavaScript for interactivity
   */
  buildScripts?(): string;

  /**
   * Get external dependencies (third-party scripts, stylesheets, and preconnects)
   * Returns an object with URLs for each dependency type
   */
  getExternalDependencies(): ExternalDependencies;

  /**
   * Get actions to display for this visualization
   * Actions are mode-aware and can be placed in header or footer
   *
   * @param data The parsed metadata
   * @param context Visualization context including mode, theme, file info
   * @returns Action configuration with header and footer actions
   */
  getActions?(data: TData, context: VisualizationContext): VisualizerActionConfig;
}

/**
 * View mode definition
 */
export interface ViewMode {
  id: string;
  label: string;
  icon?: string;
  description?: string;
}

export interface ExternalDependencies {
  preconnects: Array<{ href: string; crossorigin?: boolean }>;
  stylesheets: string[];
  scripts: string[];
}
