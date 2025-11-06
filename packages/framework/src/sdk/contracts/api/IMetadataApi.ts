/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import { IVisualizationPlugin } from '../core/IVisualizationPlugin';

/**
 * Public API for external extensions to register their visualizers
 * This interface is exposed from the extension's activate method
 */
export interface IMetadataApi {
  /**
   * Register a visualizer plugin from an external extension
   * @param visualizer The visualizer plugin to register
   */
  register(visualizer: IVisualizationPlugin): Promise<void>;

  /**
   * Unregister a visualizer plugin by its ID
   * @param pluginId The unique ID of the plugin to unregister
   */
  unregister(pluginId: string): void;
}
