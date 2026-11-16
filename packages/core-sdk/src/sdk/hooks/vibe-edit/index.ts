/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Vibe-edit feature barrel.
 *
 * ONE consumer-facing hook — `useVibeEdit` — owns the whole flow: it composes
 * the internal selection machinery (state machine + overlay + graph engine +
 * geometry) with the prompt panel and the SUBMIT_EDIT handoff. Everything else
 * exported here is a lower-level primitive kept public for advanced callers.
 *
 * Layout (separation of concern, and the whole feature removable as one dir):
 *   ui/         — the JSX/CSS layer (useVibeEdit, VibeEditPanel, MarqueeSelection)
 *   selection/  — the logic layer (SelectionGraph contract + engine, geometry,
 *                 selection state machine, shared types)
 *
 * This subpath is a BROWSER/BUNDLER-ONLY entry: it transitively imports React and
 * a side-effect `.css`, so importing it in a plain Node ESM runtime throws. The
 * inverter (`buildContextsFromNodes` / `nodeToSpatialContext`) runs in the plugin
 * iframe against live marquee selection — there is no server-side inversion. The
 * framework/web-adapter only PRODUCE `SelectableNode[]` and forward them verbatim
 * as postMessage data; they never construct a SpatialContext. So do NOT import
 * from here in a headless/server consumer — the react-free node helpers a parser
 * needs (`SelectableNode`, `sfdxPath`, `structuralId`, `hashString`) are also on
 * the main barrel, which stays React/CSS-free.
 */

// --- ui layer ---
export { useVibeEdit, isVibeEditAvailable } from './ui/useVibeEdit.js';
export type { UseVibeEditResult, UseVibeEditOptions } from './ui/useVibeEdit.js';
export { VibeEditPanel, type VibeEditChip } from './ui/VibeEditPanel.js';
export { MarqueeSelection } from './ui/MarqueeSelection.js';

// --- headless kernel + iframe host bridge ---
export {
  buildSelectionSnapshot,
  hashSelection,
  restoreItemsFromNodeIds,
} from './kernel/vibeEditKernel.js';
export {
  DEFAULT_VIBE_EDIT_CAPABILITY,
  VIBE_EDIT_PROTOCOL_VERSION,
  VibeEditHostMessageType,
} from './kernel/vibeEditTypes.js';
export type {
  VibeEditCapability,
  VibeEditHostMessageTypeValue,
  VibeEditSelectionSnapshot,
  VibeEditSessionState,
  MvReadyPayload,
  MvSetEditStatePayload,
  MvRestoreSelectionPayload,
  MvCommandResultPayload,
} from './kernel/vibeEditTypes.js';

// --- selection layer (logic) ---
export { useMarqueeSelection, type MarqueeSelectionApi } from './selection/useMarqueeSelection.js';
export { itemKey } from './selection/selectionGeometry.js';
export {
  SELECTABLE_ATTR,
  TYPE_ATTR,
  ID_ATTR,
  SELECTED_ATTR,
  HOVER_ATTR,
  COVERAGE_THRESHOLD,
  CLICK_THRESHOLD_PX,
  type SelectedItem,
} from './selection/types.js';
// SelectionGraph (C1 + C4): the normalized SelectableNode contract + the shared
// deterministic-id and SFDX-path helpers a plugin parser uses to emit it.
export {
  type SelectableNode,
  type SfdxPathInput,
  sfdxPath,
  hashString,
  structuralId,
} from './selection/selectionGraph.js';
export {
  tagSelectionGraphLive,
  buildContextsFromNodes,
  nodeToSpatialContext,
  indexNodes,
} from './selection/selectionGraphEngine.js';
