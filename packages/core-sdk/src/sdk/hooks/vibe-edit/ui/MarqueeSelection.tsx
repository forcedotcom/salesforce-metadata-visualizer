/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  selectInMarquee,
  coveredInMarquee,
  selectAtPoint,
  itemKey,
  rectFromPoints,
  type Rect,
} from '../selection/selectionGeometry.js';
import { CLICK_THRESHOLD_PX, type SelectedItem } from '../selection/types.js';
import './MarqueeSelection.css';
import { sdkT } from '../../../i18n/messages';

/**
 * Pure hover-funnel step. Given the previously-hovered key (`type::id` or null),
 * the item now under the pointer (or null), and whether a marquee drag is in
 * progress, decides whether the hover target changed and what to emit:
 *
 *   - during a drag → never emit (hover is suppressed while rubber-banding);
 *   - moving within the same element → no change (dedup by hover key);
 *   - moving onto a new element / off all elements → change, emit the item/null.
 *
 * Extracted so the transition/dedup/suppression contract is unit-testable
 * without a DOM. The component owns the RAF throttle + the hoverKey ref.
 */
export function nextHover(
  prevKey: string | null,
  hit: SelectedItem | null,
  dragging: boolean
): { changed: boolean; key: string | null; item: SelectedItem | null } {
  if (dragging) {
    return { changed: false, key: prevKey, item: null };
  }
  const key = hit ? itemKey(hit) : null;
  if (key === prevKey) {
    // No transition — nothing is emitted, so keep `item` null in every no-emit
    // branch (matches the dragging case above). Callers only read `item` when
    // `changed` is true; a consistent null here just makes the shape easier to
    // reason about.
    return { changed: false, key, item: null };
  }
  return { changed: true, key, item: hit };
}

/**
 * Pure decision for a click (drag under the threshold) that lands on empty
 * space. A plain click clears the selection only when the owner allows it;
 * additive clicks (shift/cmd/ctrl) never clear. Extracted so the contract is
 * unit-testable without a DOM.
 */
export function shouldClearOnEmptyClick(additive: boolean, clearOnEmptyClick: boolean): boolean {
  return clearOnEmptyClick && !additive;
}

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
   * Whether a plain click on empty space clears the selection. Default true.
   * A host that owns the edit session (Builder Central) sets this to false so the
   * edit box stays up while the user pans, zooms and keeps selecting; the host's
   * own close control or leaving select-mode then dismisses it.
   */
  clearOnEmptyClick?: boolean;
  /**
   * Fraction of a container the drag box must frame for the container to win over
   * its own covered children. Omit for the established rule (a covered container
   * always wins). Host-owned chrome passes WHOLE_CONTAINER_COVERAGE so dragging
   * over a few rows selects the rows, not the whole card.
   */
  wholeContainerCoverage?: number;
  /**
   * Activate (open/drill-into) the item under a double-click. Lets a host drill
   * into a nested view (e.g. a subagent's detail) WITHOUT leaving select-mode —
   * single-click still toggles selection, double-click opens. Optional: overlays
   * that have nothing to drill into simply omit it.
   */
  onActivate?: (item: SelectedItem) => void;
  /**
   * Hover changed: the most-specific selectable element now under the pointer,
   * or null when the pointer is over empty space / has left the overlay. Fires
   * only on hover-target transitions (RAF-throttled, deduped by `type::id`),
   * and is suppressed during a marquee drag. Optional; overlays with no hover
   * affordance simply omit it. Intra-core-sdk child->parent callback — never
   * crosses a wire boundary.
   */
  onHover?: (item: SelectedItem | null) => void;
  /**
   * Marquee preview changed: the full set of elements the drag box currently
   * covers, INCLUDING finer nested elements (a tile's label / description rows
   * as well as the tile), so the owner can show the dotted hover affordance on
   * every selectable the box touches while the user is still dragging. This uses
   * the raw covered set (coveredInMarquee) — NOT the ancestor-wins collapse — so
   * the finer selectables are visible mid-drag even though release selects just
   * the outermost element per {@link selectInMarquee}. RAF-throttled; fires with
   * `[]` when the drag ends or is cancelled. Optional; overlays that don't want a
   * bulk-selection preview simply omit it.
   */
  onMarqueePreview?: (items: SelectedItem[]) => void;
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
  clearOnEmptyClick = true,
  wholeContainerCoverage,
  onActivate,
  onHover,
  onMarqueePreview,
}) => {
  const overlayRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<{ x: number; y: number; additive: boolean } | null>(null);
  const [box, setBox] = useState<Rect | null>(null);
  const [spacePanning, setSpacePanning] = useState(false);
  const spacePanningRef = useRef(false);
  const dragPointerIdRef = useRef<number | null>(null);

  // Hover funnel state. rafRef throttles hit-testing to one probe per frame;
  // lastPointRef holds the most recent pointer coords the scheduled probe reads;
  // hoverKeyRef dedups so onHover fires only when the target element changes.
  const rafRef = useRef<number | null>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const hoverKeyRef = useRef<string | null>(null);

  // Resolve the DOM root to hit-test against: the overlay's positioned parent,
  // which contains the rendered visualization.
  const getRoot = useCallback((): ParentNode | null => {
    return overlayRef.current?.parentElement ?? null;
  }, []);

  const cancelDrag = useCallback((): void => {
    const pointerId = dragPointerIdRef.current;
    if (pointerId !== null && overlayRef.current?.hasPointerCapture(pointerId)) {
      overlayRef.current.releasePointerCapture(pointerId);
    }
    dragPointerIdRef.current = null;
    startRef.current = null;
    setBox(null);
    onMarqueePreview?.([]);
  }, [onMarqueePreview]);

  const setPanning = useCallback(
    (next: boolean): void => {
      spacePanningRef.current = next;
      setSpacePanning(next);
      if (next) {
        cancelDrag();
      }
    },
    [cancelDrag]
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>): void => {
      if (event.code === 'Space' && !event.nativeEvent.isComposing) {
        event.preventDefault();
        setPanning(true);
      }
    },
    [setPanning]
  );

  const handleKeyUp = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>): void => {
      if (event.code === 'Space') {
        setPanning(false);
      }
    },
    [setPanning]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!active || spacePanningRef.current || e.button !== 0) {
        return;
      }
      e.currentTarget.focus();
      startRef.current = {
        x: e.clientX,
        y: e.clientY,
        additive: e.shiftKey || e.metaKey || e.ctrlKey,
      };
      setBox(rectFromPoints(e.clientX, e.clientY, e.clientX, e.clientY));
      overlayRef.current?.setPointerCapture(e.pointerId);
      dragPointerIdRef.current = e.pointerId;
      // A drag is starting: drop any hover so the outline doesn't linger under
      // the marquee, and cancel a pending hover probe.
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (hoverKeyRef.current !== null) {
        hoverKeyRef.current = null;
        onHover?.(null);
      }
    },
    [active, onHover]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (startRef.current) {
        // Active drag: update the marquee box. Single-element hover is suppressed
        // (see nextHover's `dragging` guard), but if the owner wants a bulk
        // preview we recompute the covered set — throttled to one probe/frame —
        // so every selectable the box touches (tile AND its finer label /
        // description rows) gets the dotted hover mark live.
        const s = startRef.current;
        const marqueeRect = rectFromPoints(s.x, s.y, e.clientX, e.clientY);
        setBox(marqueeRect);
        if (onMarqueePreview) {
          lastPointRef.current = { x: e.clientX, y: e.clientY };
          if (rafRef.current === null) {
            rafRef.current = requestAnimationFrame(() => {
              rafRef.current = null;
              const start = startRef.current;
              const pt = lastPointRef.current;
              const root = getRoot();
              // Guard: the drag may have ended before this frame ran.
              if (!start || !pt || !root) {
                return;
              }
              // Preview shows the FULL covered set (incl. finer nested
              // elements); release still selects via the ancestor-wins rule.
              onMarqueePreview(
                coveredInMarquee(root, rectFromPoints(start.x, start.y, pt.x, pt.y))
              );
            });
          }
        }
        return;
      }
      // No drag: hit-test for hover, throttled to one probe per animation frame.
      if (!onHover) {
        return;
      }
      lastPointRef.current = { x: e.clientX, y: e.clientY };
      if (rafRef.current !== null) {
        return;
      }
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        const pt = lastPointRef.current;
        const root = getRoot();
        if (!pt || !root) {
          return;
        }
        const hit = selectAtPoint(root, pt.x, pt.y);
        const step = nextHover(hoverKeyRef.current, hit, startRef.current !== null);
        if (step.changed) {
          hoverKeyRef.current = step.key;
          onHover(step.item);
        }
      });
    },
    [onHover, onMarqueePreview, getRoot]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const s = startRef.current;
      startRef.current = null;
      dragPointerIdRef.current = null;
      setBox(null);
      // Drag is over: cancel a pending preview probe and clear the preview marks
      // (the covered elements become the actual selection via onReplace/onAdd).
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      onMarqueePreview?.([]);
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
        } else if (shouldClearOnEmptyClick(s.additive, clearOnEmptyClick)) {
          onClear();
        }
        return;
      }

      // Drag gesture: marquee hit-test with the >=50% coverage rule.
      const marquee = rectFromPoints(s.x, s.y, e.clientX, e.clientY);
      const items = selectInMarquee(root, marquee, undefined, wholeContainerCoverage);
      if (s.additive) {
        onAdd(items);
      } else {
        onReplace(items);
      }
    },
    [
      getRoot,
      onAdd,
      onReplace,
      onToggle,
      onClear,
      clearOnEmptyClick,
      wholeContainerCoverage,
      onMarqueePreview,
    ]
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

  // Pointer left the overlay: clear any pending probe and drop the hover. During
  // an active drag the marquee keeps rubber-banding (pointer capture), so we do
  // NOT clear the preview here — only the single-element hover, which is already
  // suppressed mid-drag. pointerup owns the preview teardown.
  const handlePointerLeave = useCallback(() => {
    if (startRef.current) {
      return;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (hoverKeyRef.current !== null) {
      hoverKeyRef.current = null;
      onHover?.(null);
    }
  }, [onHover]);

  const handlePointerCancel = useCallback(() => {
    cancelDrag();
  }, [cancelDrag]);

  // On unmount, cancel any in-flight hover probe so its callback can't run
  // against a torn-down tree, and drop a still-active hover so the parent's
  // hovered state isn't left stale (e.g. select-mode toggled off with the
  // pointer still over an element). `onHover` is read via a ref so this effect
  // stays mount/unmount-only and the callback identity can't stale it.
  const onHoverRef = useRef(onHover);
  onHoverRef.current = onHover;
  const onMarqueePreviewRef = useRef(onMarqueePreview);
  onMarqueePreviewRef.current = onMarqueePreview;
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (hoverKeyRef.current !== null) {
        hoverKeyRef.current = null;
        onHoverRef.current?.(null);
      }
      // Drop any live preview so the parent's covered set isn't left stale if
      // the overlay unmounts mid-drag (e.g. select-mode toggled off).
      onMarqueePreviewRef.current?.([]);
    };
  }, []);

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
      className={`mv-marquee-overlay${spacePanning ? ' mv-marquee-overlay--panning' : ''}`}
      tabIndex={0}
      aria-label={sdkT('vibeEdit.canvas')}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={() => setPanning(false)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handlePointerCancel}
      onPointerLeave={handlePointerLeave}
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
