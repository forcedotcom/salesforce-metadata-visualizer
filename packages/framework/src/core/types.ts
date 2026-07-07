/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IVisualizationPlugin, MetadataPluginInfo } from '@salesforce/metadata-core-sdk';

/**
 * A visualization plugin that has been validated and registered by the framework
 *
 * After registration, the `metadata` property is guaranteed to be present.
 * This type models the lifecycle: plugin authors implement `IVisualizationPlugin`,
 * but the framework manages `RegisteredPlugin` instances internally.
 *
 * @example
 * ```typescript
 * // Framework code (PluginManager)
 * const registeredPlugin: RegisteredPlugin = Object.assign(plugin, {
 *   metadata: validatedMetadata
 * });
 *
 * // Before RegisteredPlugin: (plugin as any).metadata.id
 * // After RegisteredPlugin:  plugin.metadata.id
 * ```
 */
export interface RegisteredPlugin<TData = unknown> extends IVisualizationPlugin<TData> {
  /**
   * Plugin metadata, guaranteed to be present after registration
   * Set by framework during plugin loading
   */
  readonly metadata: MetadataPluginInfo;
}
