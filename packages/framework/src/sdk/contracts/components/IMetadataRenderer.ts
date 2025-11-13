/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import { PluginContext } from '../../PluginContext';
import { Logger } from '../../utils/logger';
import { VisualizerActionConfig, ExternalDependencies } from '../types/renderer';

/**
 * Contract for rendering metadata visualizations
 */
export interface IMetadataRenderer<TData> {
  readonly logger: Logger;

  /**
   * Get the body html
   */
  buildBodyHtml(data: TData, oldData: TData | null, context: PluginContext): Promise<string>;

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
   * @param context Plugin context including mode, theme, file info
   * @returns Action configuration with header and footer actions
   */
  getActions?(data: TData, context: PluginContext): VisualizerActionConfig;
}
