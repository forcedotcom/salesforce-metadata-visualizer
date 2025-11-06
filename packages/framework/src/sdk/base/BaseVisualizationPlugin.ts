/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { BaseMetadataPlugin } from './BaseMetadataPlugin';
import { IVisualizationPlugin } from '../contracts/core/IVisualizationPlugin';
import { IMetadataRenderer } from '../contracts/components/IMetadataRenderer';

/**
 * Base class for visualization plugins
 *
 * Extends BaseMetadataPlugin and enforces that visualization plugins
 * must have a renderer. This class implements IVisualizationPlugin
 * and provides common functionality for visualization plugins.
 *
 * **Key Characteristics**:
 * - Must provide a `renderer` property (abstract, required)
 * - Cannot have a `runtime` property (TypeScript will error if added)
 * - Used for static visualization of metadata structure
 *
 * **Example Usage**:
 * ```typescript
 * class ObjectVisualizer extends BaseVisualizationPlugin<ObjectMetadata> {
 *   readonly metadata: PluginMetadata = { id: 'object', name: 'Object', ... };
 *   readonly parser = new ObjectParser();
 *   readonly renderer = new ObjectRenderer(); // Required
 * }
 * ```
 */
export abstract class BaseVisualizationPlugin<TData>
  extends BaseMetadataPlugin<TData>
  implements IVisualizationPlugin<TData>
{
  /**
   * Renderer for generating visualization HTML/SVG
   *
   * Must be provided by subclasses. This is required by the
   * IVisualizationPlugin interface.
   */
  abstract readonly renderer: IMetadataRenderer<TData>;

  // Note: runtime is NOT allowed here - TypeScript will error if added
  // This enforces that visualization plugins cannot have runtime capabilities
}
