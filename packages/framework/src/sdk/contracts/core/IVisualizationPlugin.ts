/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IMetadataPluginBase } from './IMetadataPluginBase';
import { IMetadataRenderer } from '../components/IMetadataRenderer';

/**
 * Visualization plugin contract
 *
 * Extends the base plugin contract and adds the required renderer.
 * Visualization plugins generate static visualizations (diagrams, charts, etc.)
 * from metadata files.
 *
 * **Key Characteristics**:
 * - Must have a `renderer` property (required, not optional)
 * - Cannot have a `runtime` property (TypeScript will error if added)
 * - Used for static visualization of metadata structure
 *
 * **Examples**: Object ERD, Flow diagrams, Permission Set matrices
 */
export interface IVisualizationPlugin<TData = any> extends IMetadataPluginBase<TData> {
  /**
   * Renderer for generating visualization HTML/SVG
   *
   * Required property - visualization plugins must provide a renderer
   * to generate visual representations of metadata.
   */
  readonly renderer: IMetadataRenderer<TData>;
}
