/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import { BaseMetadataPlugin } from './BaseMetadataPlugin';
import { IPreviewPlugin } from '../contracts/core/IPreviewPlugin';
import { IComponentRuntime } from '../contracts/components/IComponentRuntime';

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

  // Note: renderer is NOT allowed here - TypeScript will error if added
  // This enforces that preview plugins cannot have rendering capabilities
}
