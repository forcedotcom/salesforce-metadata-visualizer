/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import { IMetadataPluginBase } from './IMetadataPluginBase';
import { IComponentRuntime } from '../components/IComponentRuntime';

/**
 * Preview plugin contract
 *
 * Extends the base plugin contract and adds the required runtime.
 * Preview plugins provide live, interactive previews of components
 * by running them in a development server.
 *
 * **Key Characteristics**:
 * - Must have a `runtime` property (required, not optional)
 * - Cannot have a `renderer` property (TypeScript will error if added)
 * - Used for live preview of components (LWC, React, etc.)
 *
 * **Examples**: LWC component preview, React component preview
 */
export interface IPreviewPlugin<TData = any> extends IMetadataPluginBase<TData> {
  /**
   * Runtime for managing component preview servers
   *
   * Required property - preview plugins must provide a runtime
   * to manage development servers and generate preview URLs.
   */
  readonly runtime: IComponentRuntime<TData>;
}
