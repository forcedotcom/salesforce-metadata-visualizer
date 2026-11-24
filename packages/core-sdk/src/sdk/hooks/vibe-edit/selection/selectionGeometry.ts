/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  SELECTABLE_ATTR,
  TYPE_ATTR,
  ID_ATTR,
  COVERAGE_THRESHOLD,
  type SelectedItem,
} from './types.js';

/** A rectangle in client coordinates. */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Build a normalized Rect from two drag points. */
export function rectFromPoints(x1: number, y1: number, x2: number, y2: number): Rect {
  return {
    left: Math.min(x1, x2),
    top: Math.min(y1, y2),
    right: Math.max(x1, x2),
    bottom: Math.max(y1, y2),
  };
}

/** Area of the intersection of two rects (0 if they don't overlap). */
function intersectionArea(a: Rect, b: Rect): number {
  const w = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const h = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return w * h;
}

/** Area of a rect. */
function area(r: Rect): number {
  return Math.max(0, r.right - r.left) * Math.max(0, r.bottom - r.top);
}

/**
 * Fraction (0..1) of `el`'s area covered by `marquee`. This is the
 * intersection-over-element-area used by the >=50% selection rule.
 */
export function coverage(marquee: Rect, el: Rect): number {
  const elArea = area(el);
  if (elArea <= 0) {
    return 0;
  }
  return intersectionArea(marquee, el) / elArea;
}

/** Read the SelectedItem identity from a tagged element. */
export function itemOf(el: Element): SelectedItem | null {
  const type = el.getAttribute(TYPE_ATTR);
  const id = el.getAttribute(ID_ATTR);
  if (!type || !id) {
    return null;
  }
  return { type, id };
}

/** Stable key for a SelectedItem: `type::id`. */
export function itemKey(item: SelectedItem): string {
  return `${item.type}::${item.id}`;
}

/**
 * Find every selectable element under `root` whose area is >= threshold-covered
 * by the marquee, applying the **ancestor-wins** rule:
 *
 * Selectable elements nest (a field row lives inside an object card). When the
 * marquee covers an element AND its selectable ancestor, we keep only the
 * ancestor — dragging a box over a whole card selects the object, not the
 * object plus all its fields. Dragging a box over just a few rows (not enough
 * of the card) selects those fields. This gives intuitive granularity from a
 * single gesture.
 *
 * `wholeContainerCoverage` is opt-in. By default (equal to `threshold`) a covered
 * container always beats its covered children, which is the established rule for
 * VS Code and legacy hosts. A host that wants rows to win over a card that is
 * only partly framed passes a higher value (see WHOLE_CONTAINER_COVERAGE): the
 * container then wins only when framed to at least that fraction.
 */
export function selectInMarquee(
  root: ParentNode,
  marquee: Rect,
  threshold: number = COVERAGE_THRESHOLD,
  wholeContainerCoverage: number = threshold
): SelectedItem[] {
  const els = Array.from(root.querySelectorAll(`[${SELECTABLE_ATTR}]`));

  // Elements that pass the coverage threshold.
  const covered = els.filter((el) => {
    const r = el.getBoundingClientRect();
    return (
      coverage(marquee, { left: r.left, top: r.top, right: r.right, bottom: r.bottom }) >= threshold
    );
  });
  const coveredSet = new Set(covered);

  // A covered element is a "container" when another covered element sits inside it.
  const hasCoveredDescendant = new Set<Element>();
  for (const el of covered) {
    let parent = el.parentElement;
    while (parent) {
      if (coveredSet.has(parent)) {
        hasCoveredDescendant.add(parent);
      }
      parent = parent.parentElement;
    }
  }
  const isWhole = (el: Element): boolean => {
    const r = el.getBoundingClientRect();
    return (
      coverage(marquee, { left: r.left, top: r.top, right: r.right, bottom: r.bottom }) >=
      wholeContainerCoverage
    );
  };
  // Containers only win when (nearly) fully framed; a partly framed container
  // yields to the rows the user actually dragged over.
  const winners = covered.filter((el) => !hasCoveredDescendant.has(el) || isWhole(el));
  const winnerSet = new Set(winners);

  // Ancestor-wins: drop any winner that has a winning selectable ancestor.
  const result: SelectedItem[] = [];
  for (const el of winners) {
    let parent = el.parentElement;
    let hasWinningAncestor = false;
    while (parent) {
      if (winnerSet.has(parent)) {
        hasWinningAncestor = true;
        break;
      }
      parent = parent.parentElement;
    }
    if (hasWinningAncestor) {
      continue;
    }
    const item = itemOf(el);
    if (item) {
      result.push(item);
    }
  }
  return result;
}

/**
 * Every selectable element under `root` whose area is >= threshold-covered by
 * the marquee — WITHOUT the ancestor-wins collapse. Where {@link selectInMarquee}
 * returns only the outermost covered element (what actually gets selected), this
 * returns the full covered set including the finer nested elements (a card's
 * label / description rows as well as the card itself).
 *
 * Used only for the live drag preview highlight: while dragging a box over a
 * whole tile, the user sees the tile AND its inner label/description light up,
 * making the finer selectables visible — even though release still selects just
 * the tile (ancestor-wins). Purely visual; never fed to the edit handoff.
 */
export function coveredInMarquee(
  root: ParentNode,
  marquee: Rect,
  threshold: number = COVERAGE_THRESHOLD
): SelectedItem[] {
  const els = Array.from(root.querySelectorAll(`[${SELECTABLE_ATTR}]`));
  const result: SelectedItem[] = [];
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (
      coverage(marquee, { left: r.left, top: r.top, right: r.right, bottom: r.bottom }) >= threshold
    ) {
      const item = itemOf(el);
      if (item) {
        result.push(item);
      }
    }
  }
  return result;
}

/**
 * Resolve the most-specific selectable element at a point (for click): the
 * innermost tagged element containing the point. Returns null if none.
 */
export function selectAtPoint(root: ParentNode, x: number, y: number): SelectedItem | null {
  const els = Array.from(root.querySelectorAll(`[${SELECTABLE_ATTR}]`));
  let best: { el: Element; area: number } | null = null;
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) {
      continue;
    }
    const a = (r.right - r.left) * (r.bottom - r.top);
    // Smallest containing box = most specific (innermost) element.
    if (!best || a < best.area) {
      best = { el, area: a };
    }
  }
  return best ? itemOf(best.el) : null;
}
