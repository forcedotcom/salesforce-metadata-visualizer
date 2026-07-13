/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Shared, renderer-agnostic marquee selection primitives, plus the SelectionGraph
 * (C1 + C4) engine — the single, final selection path. A plugin's parser emits a
 * normalized SelectableNode[]; the engine stamps the hit-test contract onto the
 * elements the plugin rendered with data-mv-id={node.id} and builds SpatialContext
 * by a pure Map.get(id). See selectionGraph.ts / selectionGraphEngine.ts.
 */
export { MarqueeSelection } from './MarqueeSelection.js';
export { useMarqueeSelection, type MarqueeSelectionApi } from './useMarqueeSelection.js';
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
