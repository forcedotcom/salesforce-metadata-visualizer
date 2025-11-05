/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: BSD-3-Clause
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 */
import { IMetadataVisualizer } from './IMetadataVisualizer';

/**
 * Public API for external extensions to register their visualizers
 * This interface is exposed from the extension's activate method
 */
export interface IMetadataApi {
  /**
   * Register a visualizer plugin from an external extension
   * @param visualizer The visualizer plugin to register
   */
  register(visualizer: IMetadataVisualizer): Promise<void>;

  /**
   * Unregister a visualizer plugin by its ID
   * @param pluginId The unique ID of the plugin to unregister
   */
  unregister(pluginId: string): void;
}
