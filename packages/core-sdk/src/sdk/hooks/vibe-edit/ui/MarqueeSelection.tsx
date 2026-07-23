/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import React, { useCallback, useRef, useState } from 'react';
import {
  selectInMarquee,
  selectAtPoint,
  itemKey,
  rectFromPoints,
  type Rect,
} from '../selection/selectionGeometry.js';
import { CLICK_THRESHOLD_PX, type SelectedItem } from '../selection/types.js';
import './MarqueeSelection.css';

interface MarqueeSelectionProps {
  /** When false, the overlay is inert and pointer events pass through. */
  active: boolean;
  /** Currently selected items (keyed by `type::id`). */
  selected: Map<string, SelectedItem>;
  /** Replace the entire selection (drag with no modifier). */
  onReplace: (items: SelectedItem[]) => void;
  /** Add items to the selection (shift/cmd-drag). */
  onAdd: (items: SelectedItem[]) => void;
  /** Toggle a single item (click / shift-click / cmd-click). */
  onToggle: (item: SelectedItem) => void;
  /** Clear the selection (click on empty space, no modifier). */
  onClear: () => void;
  /**
   * Activate (open/drill-into) the item under a double-click. Lets a host drill
   * into a nested view (e.g. a subagent's detail) WITHOUT leaving select-mode —
   * single-click still toggles selection, double-click opens. Optional: overlays
   * that have nothing to drill into simply omit it.
   */
  onActivate?: (item: SelectedItem) => void;
}

/**
 * Renderer-agnostic marquee + click selection overlay.
 *
 * Covers its positioned parent. When `active`, a left-drag rubber-bands a
 * selection box and selects every `[data-mv-selectable]` element it covers by
 * >= the coverage threshold (ancestor-wins for nested elements). A click (drag
 * under the click threshold) toggles the most-specific element at the point.
 * Shift/Cmd makes both gestures additive, enabling discontiguous selection.
 *
 * Gestures all funnel into the four callbacks; the owner holds the selection
 * state (see useMarqueeSelection).
 */
export const MarqueeSelection: React.FC<MarqueeSelectionProps> = ({
  active,
  selected,
  onReplace,
  onAdd,
  onToggle,
  onClear,
  onActivate,
}) => {
  const overlayRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<{ x: number; y: number; additive: boolean } | null>(null);
  const [box, setBox] = useState<Rect | null>(null);

  // Resolve the DOM root to hit-test against: the overlay's positioned parent,
  // which contains the rendered visualization.
  const getRoot = useCallback((): ParentNode | null => {
    return overlayRef.current?.parentElement ?? null;
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!active || e.button !== 0) {
        return;
      }
      startRef.current = { x: e.clientX, y: e.clientY, additive: e.shiftKey || e.metaKey || e.ctrlKey };
      setBox(rectFromPoints(e.clientX, e.clientY, e.clientX, e.clientY));
      overlayRef.current?.setPointerCapture(e.pointerId);
    },
    [active]
  );

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!startRef.current) {
      return;
    }
    const s = startRef.current;
    setBox(rectFromPoints(s.x, s.y, e.clientX, e.clientY));
  }, []);

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const s = startRef.current;
      startRef.current = null;
      setBox(null);
      if (!s) {
        return;
      }
      overlayRef.current?.releasePointerCapture(e.pointerId);

      const root = getRoot();
      if (!root) {
        return;
      }

      const dist = Math.hypot(e.clientX - s.x, e.clientY - s.y);

      if (dist < CLICK_THRESHOLD_PX) {
        // Click gesture: toggle the most-specific element, or clear empty space.
        const hit = selectAtPoint(root, e.clientX, e.clientY);
        if (hit) {
          onToggle(hit);
        } else if (!s.additive) {
          onClear();
        }
        return;
      }

      // Drag gesture: marquee hit-test with the >=50% coverage rule.
      const marquee = rectFromPoints(s.x, s.y, e.clientX, e.clientY);
      const items = selectInMarquee(root, marquee);
      if (s.additive) {
        onAdd(items);
      } else {
        onReplace(items);
      }
    },
    [getRoot, onAdd, onReplace, onToggle, onClear]
  );

  // Double-click drills into the item under the pointer without leaving
  // select-mode. The single-click toggle still fires (React dispatches click
  // before dblclick), so the net effect of a double-click is: toggle on, toggle
  // off, then open — leaving the selection unchanged and the detail view open.
  const handleDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!active || !onActivate) {
        return;
      }
      const root = getRoot();
      if (!root) {
        return;
      }
      const hit = selectAtPoint(root, e.clientX, e.clientY);
      if (hit) {
        onActivate(hit);
      }
    },
    [active, onActivate, getRoot]
  );

  if (!active) {
    return null;
  }

  // Render the live marquee box relative to the overlay's own client rect.
  const overlayRect = overlayRef.current?.getBoundingClientRect();
  const boxStyle: React.CSSProperties | undefined =
    box && overlayRect
      ? {
          left: box.left - overlayRect.left,
          top: box.top - overlayRect.top,
          width: box.right - box.left,
          height: box.bottom - box.top,
        }
      : undefined;

  return (
    <div
      ref={overlayRef}
      className="mv-marquee-overlay"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDoubleClick={handleDoubleClick}
    >
      {boxStyle && <div className="mv-marquee-box" style={boxStyle} />}
      {/* selected count drives nothing here; selection visuals are applied by
          the plugin via the `selected` map (see useMarqueeSelection). */}
      <span hidden>{selected.size}</span>
    </div>
  );
};

export { itemKey };
