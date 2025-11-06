/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { BaseMetadataPlugin } from './BaseMetadataPlugin';
import { IPreviewPlugin } from '../contracts/core/IPreviewPlugin';
import { IComponentRuntime } from '../contracts/components/IComponentRuntime';
import { IMetadataRenderer } from '../contracts/components/IMetadataRenderer';

/**
 * Base class for preview plugins
 *
 * Extends BaseMetadataPlugin and enforces that preview plugins
 * must have a runtime. This class implements IPreviewPlugin
 * and provides common functionality for preview plugins.
 *
 * **Key Characteristics**:
 * - Must provide a `runtime` property (abstract, required)
 * - Cannot have a `renderer` property (TypeScript will error if added)
 * - Used for live preview of components
 *
 * **Example Usage**:
 * ```typescript
 * class LwcComponentVisualizer extends BasePreviewPlugin<LwcComponent> {
 *   readonly metadata: PluginMetadata = { id: 'lwc', name: 'LWC', ... };
 *   readonly parser = new LwcComponentParser();
 *   readonly runtime = new LwrRuntime(); // Required
 * }
 * ```
 */
export abstract class BasePreviewPlugin<TData>
  extends BaseMetadataPlugin<TData>
  implements IPreviewPlugin<TData>
{
  /**
   * Runtime for managing component preview servers
   *
   * Must be provided by subclasses. This is required by the
   * IPreviewPlugin interface.
   */
  abstract readonly runtime: IComponentRuntime<TData>;

  /**
   * Optional renderer for generating preview HTML container
   *
   * Preview plugins may optionally provide a renderer to generate
   * custom HTML for the preview container (e.g., iframe wrapper).
   * If not provided, the framework will generate a default iframe container.
   */
  readonly renderer?: IMetadataRenderer<TData>;
}
