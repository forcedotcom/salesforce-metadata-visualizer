/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IMetadataPluginBase } from './IMetadataPluginBase';
import { IComponentRuntime } from '../components/IComponentRuntime';
import { IMetadataRenderer } from '../components/IMetadataRenderer';

/**
 * Preview plugin contract
 *
 * Extends the base plugin contract and adds the required runtime.
 * Preview plugins provide live, interactive previews of components
 * by running them in a development server.
 *
 * **Key Characteristics**:
 * - Must have a `runtime` property (required, not optional)
 * - May optionally have a `renderer` property for generating preview HTML
 * - Used for live preview of components (LWC, React, etc.)
 *
 * **Note**: While preview plugins focus on runtime management, they may
 * also provide renderers to generate the HTML container for the preview
 * (e.g., iframe wrapper). The framework will use the renderer if provided,
 * otherwise it will generate a default iframe container.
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

  /**
   * Optional renderer for generating preview HTML container
   *
   * If provided, the framework will use this renderer to generate
   * the HTML that contains the preview (e.g., iframe wrapper).
   * If not provided, the framework will generate a default iframe container.
   */
  readonly renderer?: IMetadataRenderer<TData>;
}
