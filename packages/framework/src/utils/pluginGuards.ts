/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IVisualizationPlugin } from '../sdk/contracts/core/IVisualizationPlugin';
import { IPreviewPlugin } from '../sdk/contracts/core/IPreviewPlugin';

/**
 * Type guard for visualization plugins
 *
 * Checks if a plugin is a visualization plugin by checking for the
 * required `renderer` property.
 *
 * @param plugin - Plugin to check (can be visualization or preview)
 * @returns true if the plugin is a visualization plugin
 *
 * @example
 * ```typescript
 * if (isVisualizationPlugin(plugin)) {
 *   // TypeScript knows plugin has renderer property
 *   const html = await plugin.renderer.buildBodyHtml(data, context);
 * }
 * ```
 */
export function isVisualizationPlugin(
  plugin: IVisualizationPlugin | IPreviewPlugin
): plugin is IVisualizationPlugin {
  return 'renderer' in plugin && plugin.renderer !== undefined;
}

/**
 * Type guard for preview plugins
 *
 * Checks if a plugin is a preview plugin by checking for the
 * required `runtime` property.
 *
 * @param plugin - Plugin to check (can be visualization or preview)
 * @returns true if the plugin is a preview plugin
 *
 * @example
 * ```typescript
 * if (isPreviewPlugin(plugin)) {
 *   // TypeScript knows plugin has runtime property
 *   const url = await plugin.runtime.generatePreviewUrl(data);
 * }
 * ```
 */
export function isPreviewPlugin(
  plugin: IVisualizationPlugin | IPreviewPlugin
): plugin is IPreviewPlugin {
  return 'runtime' in plugin && plugin.runtime !== undefined;
}
