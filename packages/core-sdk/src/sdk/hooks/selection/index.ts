/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Shared, renderer-agnostic marquee selection. Plugins tag selectable DOM
 * elements with data-mv-selectable / data-mv-type / data-mv-id, render the
 * MarqueeSelection overlay driven by useMarqueeSelection, and map the resulting
 * SelectedItem[] to their own context. See types.ts for the contract.
 *
 * Smart Auto-Discovery: For plugins with semantic data attributes (data-object-id,
 * data-field-id, etc.), use useSmartAutoMarqueeSelection() which automatically
 * discovers, tags, and builds context with ZERO plugin code.
 */
export { MarqueeSelection } from './MarqueeSelection.js';
export { useMarqueeSelection, type MarqueeSelectionApi } from './useMarqueeSelection.js';
export {
  useSmartAutoMarqueeSelection,
  type UseSmartAutoMarqueeSelectionOptions,
  type SelectableElementDescriptor,
  type AutoMarqueeSelectionApi,
  type VibeEditChip,
  type SpatialContext,
} from './useSmartAutoMarqueeSelection.js';
export { itemKey } from './hitTest.js';
export {
  SELECTABLE_ATTR,
  TYPE_ATTR,
  ID_ATTR,
  COVERAGE_THRESHOLD,
  CLICK_THRESHOLD_PX,
  type SelectedItem,
} from './types.js';
// SelectionGraph (C1 + C4): the normalized SelectableNode contract + the shared
// deterministic-id and SFDX-path helpers a plugin parser uses to emit it.
export {
  type SelectableNode,
  type SfdxPathInput,
  sfdxPath,
  hashString,
  structuralId,
} from './selectionGraph.js';
export {
  tagSelectionGraphLive,
  buildContextsFromNodes,
  nodeToSpatialContext,
  indexNodes,
} from './selectionGraphEngine.js';
