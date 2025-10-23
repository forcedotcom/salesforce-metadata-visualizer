/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import { VisualizationContext, RenderOptions } from '../types/VisualizationContext';
import { VisualizerActionConfig } from './IMetadataVisualizer';

/**
 * Contract for rendering metadata visualizations
 */
export interface IMetadataRenderer<TData> {
  /**
   * Render the visualization as HTML
   */
  render(data: TData, context: VisualizationContext, options?: RenderOptions): Promise<string>;

  /**
   * Get the body html
   */
  buildBodyHtml(data: TData, context: VisualizationContext): Promise<string>;

  /**
   * Get available view modes (e.g., 'diagram', 'list', 'tree')
   */
  getViewModes?(): ViewMode[];

  /**
   * Render a specific view mode
   */
  renderViewMode?(
    mode: string,
    data: TData,
    context: VisualizationContext,
    options?: RenderOptions
  ): Promise<string>;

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
