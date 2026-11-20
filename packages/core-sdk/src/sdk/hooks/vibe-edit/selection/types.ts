/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Shared, renderer-agnostic marquee selection.
 *
 * Any visualization (ERD nodes, UEM tree, permission-set grid, flow diagram)
 * gets consistent drag + click selection by tagging its selectable DOM elements
 * with three data attributes — nothing else is required of the renderer:
 *
 *   data-mv-selectable           marks the element as a selection target
 *   data-mv-type="field"         the element kind (plugin-defined)
 *   data-mv-id="Obj__c::Fld__c"  a stable id unique within the visualization
 *
 * The overlay hit-tests purely by on-screen geometry (getBoundingClientRect),
 * so it works identically across rendering technologies and transforms
 * (React Flow zoom/pan included), since both the marquee and the elements are
 * measured in the same client-coordinate space.
 */

/** Data attribute names — the contract every plugin opts into. */
export const SELECTABLE_ATTR = 'data-mv-selectable';
export const TYPE_ATTR = 'data-mv-type';
export const ID_ATTR = 'data-mv-id';

/**
 * DOM attributes reflected onto the matching `[data-mv-id]` element by
 * useVibeEdit to drive the selected/hover outline. These are DOM-internal.
 * IMPORTANT: the CSS attribute selectors in `useVibeEdit.css`
 * (`[data-mv-selected]`, `[data-mv-hover]`) are string literals that must
 * mirror these exact values — keep them in sync.
 */
export const SELECTED_ATTR = 'data-mv-selected';
export const HOVER_ATTR = 'data-mv-hover';

/** A single selected element resolved from the DOM. */
export interface SelectedItem {
  /** Plugin-defined element kind, from data-mv-type (e.g. 'object', 'field'). */
  type: string;
  /** Stable id within the visualization, from data-mv-id. */
  id: string;
}

/** Fraction of an element's area the marquee must cover to select it (drag). */
export const COVERAGE_THRESHOLD = 0.5;

/**
 * Fraction of a CONTAINER's area the marquee must cover for the container to win
 * over its own covered children. A card spans all its inner rows, so dragging
 * over a few rows incidentally covers a slice of the card; below this the user
 * meant the rows, not the card. Elements with no covered children still select
 * at {@link COVERAGE_THRESHOLD}.
 */
export const WHOLE_CONTAINER_COVERAGE = 0.8;

/** Pointer travel (px) under which a gesture is treated as a click, not a drag. */
export const CLICK_THRESHOLD_PX = 5;
