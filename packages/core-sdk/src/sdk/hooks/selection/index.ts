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
