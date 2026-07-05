/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * @salesforce/metadata-visualizer-selection
 *
 * The plugin-side vibe-edit selection engine. Promoted out of core-sdk so
 * core-sdk stays contracts-only; this package owns 100% of the selection logic
 * (marquee/click selection, zero-code auto-discovery, chips, and the SUBMIT_EDIT
 * handoff) and is bundled into the plugin's iframe React tree — the only place
 * the selectable DOM exists (see the vibe-edit-generic wiki, Option 2).
 *
 * Plugins depend on this package (never on packages/framework), keeping the
 * dependency graph acyclic: core-sdk ← selection ← plugins.
 */

// The drop-in hook: owns marquee state + overlay + panel + toggle + chips + the
// SUBMIT_EDIT handoff. Zero-descriptor by default — a plugin calls
// useVibeEdit({ data }) and renders the semantic data-*-id attributes it already
// emits. spec.map (legacy) and spec.descriptors (Phase 3) remain as fallbacks.
export { useVibeEdit } from './useVibeEdit.js';
export type {
  VibeEditSpec,
  UseVibeEditResult,
  UseVibeEditOptions,
  SelectableProps,
} from './useVibeEdit.js';

// Selection primitives (renderer-agnostic marquee + the prompt panel) plus the
// smart auto-discovery surface and the data-mv-* attribute contract.
export {
  MarqueeSelection,
  useMarqueeSelection,
  useSmartAutoMarqueeSelection,
  type MarqueeSelectionApi,
  type AutoMarqueeSelectionApi,
  type SelectableElementDescriptor,
  type UseSmartAutoMarqueeSelectionOptions,
  itemKey,
  SELECTABLE_ATTR,
  TYPE_ATTR,
  ID_ATTR,
  COVERAGE_THRESHOLD,
  CLICK_THRESHOLD_PX,
  type SelectedItem,
} from './selection/index.js';
export { VibeEditPanel, type VibeEditChip } from './vibeEdit/index.js';

// Zero-code Phase-4 surface: feature flags gating the auto path, exclusion rules
// (keep UI chrome out of the selectable set), and the stable-id generator
// (deterministic ids for elements lacking a usable stable id, e.g. FlexiPage
// random-id rows). Plus the selection contracts (canonical SpatialContext/
// EditRequest re-exported from core-sdk — no duplicate definitions).
export {
  resolveVibeEditFlags,
  DEFAULT_VIBE_EDIT_FLAGS,
  type VibeEditFlags,
} from './selection/zeroCode/vibeEditFlags.js';
export {
  DEFAULT_EXCLUSION_RULES,
  mergeExclusionRules,
  isExcluded,
  exclusionCoverage,
  type ExclusionRule,
} from './selection/zeroCode/exclusionRules.js';
export {
  generateId,
  hashString,
  inspectPath,
  detectCollisions,
  type IdSource,
  type ResolvedId,
  type IdCollision,
} from './selection/zeroCode/semanticIdGenerator.js';

// Re-export the canonical selection contracts so consumers can import them from
// this package too (they remain defined once, in core-sdk).
export type { SpatialContext, EditRequest } from '@salesforce/metadata-core-sdk';
