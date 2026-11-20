/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Hover-seam contract for MarqueeSelection. The overlay throttles pointer moves
 * through requestAnimationFrame and then feeds each probe into the pure
 * `nextHover` funnel; these tests exercise that funnel directly (no DOM needed):
 * it decides whether the hover target changed, dedups within an element,
 * suppresses hover during a marquee drag, and clears on pointerleave/down.
 */

import { nextHover, shouldClearOnEmptyClick } from '../MarqueeSelection.js';
import { HOVER_ATTR } from '../../selection/types.js';
import type { SelectedItem } from '../../selection/types.js';

const FIELD: SelectedItem = { type: 'field', id: 'field_industry' };
const OBJECT: SelectedItem = { type: 'object', id: 'object_acct' };

/**
 * Replay a stream of (hit, dragging) probes through the funnel exactly as the
 * component does (carrying the hover key forward), collecting each emitted
 * value so tests can assert the call sequence.
 */
function replay(
  probes: Array<{ hit: SelectedItem | null; dragging?: boolean }>,
  startKey: string | null = null
): Array<SelectedItem | null> {
  let key = startKey;
  const emitted: Array<SelectedItem | null> = [];
  for (const p of probes) {
    const step = nextHover(key, p.hit ?? null, p.dragging ?? false);
    if (step.changed) {
      key = step.key;
      emitted.push(step.item);
    }
  }
  return emitted;
}

describe('MarqueeSelection hover funnel (nextHover)', () => {
  it('fires onHover with the (innermost) item the probe resolves on move', () => {
    // The component hands nextHover the element selectAtPoint resolved (innermost
    // wins there); the funnel emits it on the first transition.
    const emitted = replay([{ hit: FIELD }]);
    expect(emitted).toEqual([FIELD]);
  });

  it('emits null when the pointer leaves all elements (pointerleave)', () => {
    // Hovered onto FIELD, then a leave probe with no hit → one null emit.
    const emitted = replay([{ hit: FIELD }, { hit: null }]);
    expect(emitted).toEqual([FIELD, null]);
  });

  it('dedups by hover key: moving within one element fires at most once', () => {
    const emitted = replay([{ hit: FIELD }, { hit: FIELD }, { hit: FIELD }]);
    expect(emitted).toEqual([FIELD]);
    // ...and a transition to a different element fires again.
    const emitted2 = replay([{ hit: FIELD }, { hit: FIELD }, { hit: OBJECT }]);
    expect(emitted2).toEqual([FIELD, OBJECT]);
  });

  it('never fires onHover while a marquee drag is in progress', () => {
    const emitted = replay([
      { hit: FIELD, dragging: true },
      { hit: OBJECT, dragging: true },
      { hit: null, dragging: true },
    ]);
    expect(emitted).toEqual([]);
  });

  it('reflects hover under the HOVER_ATTR attribute name', () => {
    expect(HOVER_ATTR).toBe('data-mv-hover');
  });

  it('returns item: null in every no-emit branch (consistent shape)', () => {
    // Both no-emit paths — drag-suppressed and same-key dedup — carry item null,
    // so a caller never reads a stale item off a `changed: false` step.
    const dragStep = nextHover('field::field_industry', FIELD, true);
    expect(dragStep).toEqual({ changed: false, key: 'field::field_industry', item: null });

    const sameKeyStep = nextHover('field::field_industry', FIELD, false);
    expect(sameKeyStep).toEqual({ changed: false, key: 'field::field_industry', item: null });

    // The one emitting branch still carries the resolved item.
    const changedStep = nextHover(null, FIELD, false);
    expect(changedStep).toEqual({ changed: true, key: 'field::field_industry', item: FIELD });
  });
});

describe('MarqueeSelection empty-space click (shouldClearOnEmptyClick)', () => {
  it('clears on a plain empty-space click by default (legacy hosts)', () => {
    expect(shouldClearOnEmptyClick(false, true)).toBe(true);
  });

  it('keeps the selection on a plain empty-space click when the host owns the session', () => {
    expect(shouldClearOnEmptyClick(false, false)).toBe(false);
  });

  it('never clears on an additive click', () => {
    expect(shouldClearOnEmptyClick(true, true)).toBe(false);
    expect(shouldClearOnEmptyClick(true, false)).toBe(false);
  });
});
