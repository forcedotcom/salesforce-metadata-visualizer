/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Geometry contract for the selection layer. selectInMarquee's ancestor-wins
 * rule and selectAtPoint's innermost-wins rule are pure functions over an
 * element's `getBoundingClientRect()` + `data-mv-*` attributes + `parentElement`
 * chain — so we exercise them here against a tiny hand-built DOM shim (no jsdom
 * needed under the node test environment). These rules decide the granularity of
 * every marquee drag and click; a silent regression here is exactly what the
 * reviewer flagged, so they get direct coverage.
 */

import {
  rectFromPoints,
  coverage,
  itemOf,
  itemKey,
  selectInMarquee,
  coveredInMarquee,
  selectAtPoint,
  type Rect,
} from '../selectionGeometry.js';
import { SELECTABLE_ATTR, TYPE_ATTR, ID_ATTR, WHOLE_CONTAINER_COVERAGE } from '../types.js';

/**
 * Minimal fake of the DOM surface the geometry functions touch: a bounding box,
 * the three `data-mv-*` attributes, and a parent link. `parentElement` is typed
 * loosely so we can chain fakes without pulling in lib.dom's full Element.
 */
class FakeEl {
  parentElement: FakeEl | null = null;
  constructor(
    private readonly rect: Rect,
    private readonly attrs: Record<string, string>
  ) {}
  getBoundingClientRect(): Rect {
    return this.rect;
  }
  getAttribute(name: string): string | null {
    return this.attrs[name] ?? null;
  }
}

/** Build a selectable FakeEl with the required data-mv-* attributes. */
function selectable(type: string, id: string, rect: Rect): FakeEl {
  return new FakeEl(rect, { [SELECTABLE_ATTR]: '', [TYPE_ATTR]: type, [ID_ATTR]: id });
}

/** A root whose querySelectorAll returns exactly the elements we hand it. */
function rootOf(els: FakeEl[]): ParentNode {
  return {
    querySelectorAll: () => els as unknown as NodeListOf<Element>,
  } as unknown as ParentNode;
}

describe('rectFromPoints', () => {
  it('normalizes regardless of drag direction', () => {
    const a = rectFromPoints(10, 20, 30, 40);
    const b = rectFromPoints(30, 40, 10, 20);
    expect(a).toEqual({ left: 10, top: 20, right: 30, bottom: 40 });
    expect(b).toEqual(a);
  });
});

describe('coverage', () => {
  const el: Rect = { left: 0, top: 0, right: 100, bottom: 100 };

  it('is 1 when the element is fully inside the marquee', () => {
    expect(coverage({ left: -10, top: -10, right: 200, bottom: 200 }, el)).toBe(1);
  });

  it('is 0 when there is no overlap', () => {
    expect(coverage({ left: 200, top: 200, right: 300, bottom: 300 }, el)).toBe(0);
  });

  it('is the intersection-over-element-area fraction on partial overlap', () => {
    // Marquee covers the left half (50x100) of a 100x100 element → 0.5.
    expect(coverage({ left: 0, top: 0, right: 50, bottom: 100 }, el)).toBe(0.5);
  });

  it('is 0 for a zero-area element (no divide-by-zero)', () => {
    expect(
      coverage({ left: 0, top: 0, right: 10, bottom: 10 }, { left: 5, top: 5, right: 5, bottom: 5 })
    ).toBe(0);
  });
});

describe('itemOf / itemKey', () => {
  it('reads identity from data-mv-type/id', () => {
    const el = selectable('object', 'acct', { left: 0, top: 0, right: 1, bottom: 1 });
    expect(itemOf(el as unknown as Element)).toEqual({ type: 'object', id: 'acct' });
  });

  it('returns null when type or id is missing', () => {
    const el = new FakeEl({ left: 0, top: 0, right: 1, bottom: 1 }, { [SELECTABLE_ATTR]: '' });
    expect(itemOf(el as unknown as Element)).toBeNull();
  });

  it('keys as type::id', () => {
    expect(itemKey({ type: 'field', id: 'industry' })).toBe('field::industry');
  });
});

describe('selectInMarquee (ancestor-wins)', () => {
  it('keeps the covered ancestor and drops its covered descendant', () => {
    const card = selectable('object', 'acct', { left: 0, top: 0, right: 100, bottom: 100 });
    const field = selectable('field', 'industry', { left: 10, top: 40, right: 90, bottom: 60 });
    field.parentElement = card;
    // Marquee covers the whole card (and thus the field too).
    const items = selectInMarquee(rootOf([card, field]), {
      left: 0,
      top: 0,
      right: 100,
      bottom: 100,
    });
    expect(items).toEqual([{ type: 'object', id: 'acct' }]);
  });

  it('selects the descendant when the ancestor is not sufficiently covered', () => {
    const card = selectable('object', 'acct', { left: 0, top: 0, right: 100, bottom: 100 });
    const field = selectable('field', 'industry', { left: 10, top: 40, right: 90, bottom: 60 });
    field.parentElement = card;
    // Marquee covers only the field band → card coverage < 50%, field ~100%.
    const items = selectInMarquee(rootOf([card, field]), {
      left: 0,
      top: 38,
      right: 100,
      bottom: 62,
    });
    expect(items).toEqual([{ type: 'field', id: 'industry' }]);
  });

  it('keeps the rows, not the card, when the card is only partly framed (50-80%)', () => {
    const card = selectable('object', 'acct', { left: 0, top: 0, right: 100, bottom: 100 });
    const f1 = selectable('field', 'name', { left: 10, top: 10, right: 90, bottom: 30 });
    const f2 = selectable('field', 'phone', { left: 10, top: 35, right: 90, bottom: 55 });
    f1.parentElement = card;
    f2.parentElement = card;
    // Marquee frames the top 60% of the card: card coverage 0.6 (>= 0.5, < 0.8)
    // and both rows fully inside it.
    const items = selectInMarquee(
      rootOf([card, f1, f2]),
      { left: 0, top: 0, right: 100, bottom: 60 },
      undefined,
      WHOLE_CONTAINER_COVERAGE
    );
    expect(items).toEqual([
      { type: 'field', id: 'name' },
      { type: 'field', id: 'phone' },
    ]);
  });

  it('keeps the card (established rule) at 50-80% unless the host opts in', () => {
    const card = selectable('object', 'acct', { left: 0, top: 0, right: 100, bottom: 100 });
    const f1 = selectable('field', 'name', { left: 10, top: 10, right: 90, bottom: 30 });
    const f2 = selectable('field', 'phone', { left: 10, top: 35, right: 90, bottom: 55 });
    f1.parentElement = card;
    f2.parentElement = card;
    const items = selectInMarquee(rootOf([card, f1, f2]), {
      left: 0,
      top: 0,
      right: 100,
      bottom: 60,
    });
    expect(items).toEqual([{ type: 'object', id: 'acct' }]);
  });

  it('keeps the card when it is framed to 80% or more', () => {
    const card = selectable('object', 'acct', { left: 0, top: 0, right: 100, bottom: 100 });
    const f1 = selectable('field', 'name', { left: 10, top: 10, right: 90, bottom: 30 });
    f1.parentElement = card;
    const items = selectInMarquee(
      rootOf([card, f1]),
      { left: 0, top: 0, right: 100, bottom: 85 },
      undefined,
      WHOLE_CONTAINER_COVERAGE
    );
    expect(items).toEqual([{ type: 'object', id: 'acct' }]);
  });

  it('returns every covered top-level element when none nests', () => {
    const a = selectable('object', 'a', { left: 0, top: 0, right: 40, bottom: 40 });
    const b = selectable('object', 'b', { left: 60, top: 0, right: 100, bottom: 40 });
    const items = selectInMarquee(rootOf([a, b]), { left: 0, top: 0, right: 100, bottom: 40 });
    expect(items).toEqual([
      { type: 'object', id: 'a' },
      { type: 'object', id: 'b' },
    ]);
  });
});

describe('coveredInMarquee (drag preview — no ancestor-wins collapse)', () => {
  it('returns BOTH the covered ancestor and its covered descendant', () => {
    const card = selectable('object', 'acct', { left: 0, top: 0, right: 100, bottom: 100 });
    const field = selectable('field', 'industry', { left: 10, top: 40, right: 90, bottom: 60 });
    field.parentElement = card;
    // Same box as the ancestor-wins test, but here the finer element is kept too
    // — this is what lights up the label/description rows during a drag.
    const items = coveredInMarquee(rootOf([card, field]), {
      left: 0,
      top: 0,
      right: 100,
      bottom: 100,
    });
    expect(items).toEqual([
      { type: 'object', id: 'acct' },
      { type: 'field', id: 'industry' },
    ]);
  });

  it('excludes elements the box does not sufficiently cover', () => {
    const card = selectable('object', 'acct', { left: 0, top: 0, right: 100, bottom: 100 });
    const field = selectable('field', 'industry', { left: 10, top: 40, right: 90, bottom: 60 });
    field.parentElement = card;
    // Box over the field band only: card coverage < 50% is dropped, field kept.
    const items = coveredInMarquee(rootOf([card, field]), {
      left: 0,
      top: 38,
      right: 100,
      bottom: 62,
    });
    expect(items).toEqual([{ type: 'field', id: 'industry' }]);
  });
});

describe('selectAtPoint (innermost-wins)', () => {
  const card = selectable('object', 'acct', { left: 0, top: 0, right: 100, bottom: 100 });
  const field = selectable('field', 'industry', { left: 10, top: 40, right: 90, bottom: 60 });

  it('resolves the smallest (innermost) box containing the point', () => {
    // Point is inside both the card and the field → the field's box is smaller.
    const hit = selectAtPoint(rootOf([card, field]), 50, 50);
    expect(hit).toEqual({ type: 'field', id: 'industry' });
  });

  it('resolves the ancestor when the point is outside the descendant', () => {
    const hit = selectAtPoint(rootOf([card, field]), 5, 5);
    expect(hit).toEqual({ type: 'object', id: 'acct' });
  });

  it('returns null when the point is over no selectable element', () => {
    expect(selectAtPoint(rootOf([card, field]), 500, 500)).toBeNull();
  });
});
