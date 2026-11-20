/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * The glow draws one ring per OUTERMOST selectable element. These tests pin that
 * rule (no second ring inside a card), and that unmeasurable / off-screen boxes
 * never produce a glow. Pure function over fakes, matching the node test env.
 */

import {
  collectGlowBoxes,
  GLOW_CLEAR_MS,
  GLOW_HOLD_MS,
  HINT_VISIBLE_MS,
  type GlowSourceElement,
} from '../SelectModeAffordances.js';

const VIEWPORT = { width: 1000, height: 800 };

function el(
  rect: { left: number; top: number; width: number; height: number },
  parent: GlowSourceElement | null = null
): GlowSourceElement {
  return { parentElement: parent, getBoundingClientRect: () => rect };
}

describe('collectGlowBoxes', () => {
  it('returns one box per top-level selectable', () => {
    const a = el({ left: 10, top: 10, width: 100, height: 50 });
    const b = el({ left: 200, top: 10, width: 100, height: 50 });
    expect(collectGlowBoxes([a, b], VIEWPORT)).toEqual([
      { left: 10, top: 10, width: 100, height: 50 },
      { left: 200, top: 10, width: 100, height: 50 },
    ]);
  });

  it('skips a selectable nested inside another selectable (no inner ring)', () => {
    const card = el({ left: 0, top: 0, width: 300, height: 200 });
    const row = el({ left: 10, top: 40, width: 280, height: 20 }, card);
    expect(collectGlowBoxes([card, row], VIEWPORT)).toEqual([
      { left: 0, top: 0, width: 300, height: 200 },
    ]);
  });

  it('finds an ancestor through non-selectable wrappers', () => {
    const card = el({ left: 0, top: 0, width: 300, height: 200 });
    const wrapper = el({ left: 0, top: 0, width: 300, height: 200 }, card);
    const row = el({ left: 10, top: 40, width: 280, height: 20 }, wrapper);
    // Only `card` and `row` are selectable; `wrapper` is not in the list.
    expect(collectGlowBoxes([card, row], VIEWPORT)).toHaveLength(1);
  });

  it('drops zero-area elements', () => {
    expect(collectGlowBoxes([el({ left: 5, top: 5, width: 0, height: 40 })], VIEWPORT)).toEqual([]);
    expect(collectGlowBoxes([el({ left: 5, top: 5, width: 40, height: 0 })], VIEWPORT)).toEqual([]);
  });

  it('drops elements wholly outside the viewport but keeps partly visible ones', () => {
    const off = el({ left: 2000, top: 10, width: 50, height: 50 });
    const above = el({ left: 10, top: -200, width: 50, height: 50 });
    const partly = el({ left: -20, top: 10, width: 50, height: 50 });
    expect(collectGlowBoxes([off, above, partly], VIEWPORT)).toEqual([
      { left: -20, top: 10, width: 50, height: 50 },
    ]);
  });

  it('returns nothing when there are no selectables', () => {
    expect(collectGlowBoxes([], VIEWPORT)).toEqual([]);
  });
});

describe('affordance timing', () => {
  it('fades the glow out before dropping it, and keeps the toast long enough to read', () => {
    expect(GLOW_HOLD_MS).toBeLessThan(GLOW_CLEAR_MS);
    expect(HINT_VISIBLE_MS).toBeGreaterThanOrEqual(3000);
  });
});
