/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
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
