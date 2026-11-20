/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './SelectModeAffordances.css';

/** Screen-space box of one selectable element, in viewport (fixed) coordinates. */
export interface GlowBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** How long the toast stays up before dismissing itself. */
export const HINT_VISIBLE_MS = 4500;
/** Glow fades in on the first frame, holds, then fades out at this mark. */
export const GLOW_HOLD_MS = 1400;
/** Glow boxes are dropped from the DOM once the fade-out has finished. */
export const GLOW_CLEAR_MS = 1950;

/** Minimal element surface the glow collector needs (lets tests use a fake). */
export interface GlowSourceElement {
  parentElement: GlowSourceElement | null;
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
}

/**
 * Boxes to glow when select mode arms: one per OUTERMOST selectable element.
 * Selectable elements nest (a card contains its rows) and a marquee over a whole
 * card selects the card, so glowing the rows too would draw a second ring inside
 * the first. Zero-area elements and elements wholly outside the viewport are
 * dropped.
 */
export function collectGlowBoxes(
  elements: readonly GlowSourceElement[],
  viewport: { width: number; height: number }
): GlowBox[] {
  const all = new Set<GlowSourceElement>(elements);
  const boxes: GlowBox[] = [];
  for (const el of elements) {
    let ancestor = el.parentElement;
    let nested = false;
    while (ancestor) {
      if (all.has(ancestor)) {
        nested = true;
        break;
      }
      ancestor = ancestor.parentElement;
    }
    if (nested) {
      continue;
    }
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      continue;
    }
    if (
      r.left + r.width < 0 ||
      r.top + r.height < 0 ||
      r.left > viewport.width ||
      r.top > viewport.height
    ) {
      continue;
    }
    boxes.push({ left: r.left, top: r.top, width: r.width, height: r.height });
  }
  return boxes;
}

const CURSOR_ICON = (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" focusable="false">
    <path
      d="M11.5 2H10.5C10.3674 2 10.2402 2.05268 10.1464 2.14645C10.0527 2.24021 10 2.36739 10 2.5C10 2.63261 10.0527 2.75979 10.1464 2.85355C10.2402 2.94732 10.3674 3 10.5 3H11V3.5C11 3.63261 11.0527 3.75979 11.1464 3.85355C11.2402 3.94732 11.3674 4 11.5 4C11.6326 4 11.7598 3.94732 11.8536 3.85355C11.9473 3.75979 12 3.63261 12 3.5V2.5C12 2.36739 11.9473 2.24021 11.8536 2.14645C11.7598 2.05268 11.6326 2 11.5 2V2Z"
      fill="currentColor"
    />
    <path
      d="M2.5 8C2.63261 8 2.75979 7.94732 2.85355 7.85355C2.94732 7.75979 3 7.63261 3 7.5V6.5C3 6.36739 2.94732 6.24021 2.85355 6.14645C2.75979 6.05268 2.63261 6 2.5 6C2.36739 6 2.24021 6.05268 2.14645 6.14645C2.05268 6.24021 2 6.36739 2 6.5V7.5C2 7.63261 2.05268 7.75979 2.14645 7.85355C2.24021 7.94732 2.36739 8 2.5 8Z"
      fill="currentColor"
    />
    <path
      d="M11.5 6C11.3674 6 11.2402 6.05268 11.1464 6.14645C11.0527 6.24021 11 6.36739 11 6.5V7.5C11 7.63261 11.0527 7.75979 11.1464 7.85355C11.2402 7.94732 11.3674 8 11.5 8C11.6326 8 11.7598 7.94732 11.8536 7.85355C11.9473 7.75979 12 7.63261 12 7.5V6.5C12 6.36739 11.9473 6.24021 11.8536 6.14645C11.7598 6.05268 11.6326 6 11.5 6Z"
      fill="currentColor"
    />
    <path
      d="M3.5 2H2.5C2.36739 2 2.24021 2.05268 2.14645 2.14645C2.05268 2.24021 2 2.36739 2 2.5V3.5C2 3.63261 2.05268 3.75979 2.14645 3.85355C2.24021 3.94732 2.36739 4 2.5 4C2.63261 4 2.75979 3.94732 2.85355 3.85355C2.94732 3.75979 3 3.63261 3 3.5V3H3.5C3.63261 3 3.75979 2.94732 3.85355 2.85355C3.94732 2.75979 4 2.63261 4 2.5C4 2.36739 3.94732 2.24021 3.85355 2.14645C3.75979 2.05268 3.63261 2 3.5 2V2Z"
      fill="currentColor"
    />
    <path
      d="M6.5 3H7.5C7.63261 3 7.75979 2.94732 7.85355 2.85355C7.94732 2.75979 8 2.63261 8 2.5C8 2.36739 7.94732 2.24021 7.85355 2.14645C7.75979 2.05268 7.63261 2 7.5 2H6.5C6.36739 2 6.24021 2.05268 6.14645 2.14645C6.05268 2.24021 6 2.36739 6 2.5C6 2.63261 6.05268 2.75979 6.14645 2.85355C6.24021 2.94732 6.36739 3 6.5 3V3Z"
      fill="currentColor"
    />
    <path
      d="M3.5 11H3V10.5C3 10.3674 2.94732 10.2402 2.85355 10.1464C2.75979 10.0527 2.63261 10 2.5 10C2.36739 10 2.24021 10.0527 2.14645 10.1464C2.05268 10.2402 2 10.3674 2 10.5V11.5C2 11.6326 2.05268 11.7598 2.14645 11.8536C2.24021 11.9473 2.36739 12 2.5 12H3.5C3.63261 12 3.75979 11.9473 3.85355 11.8536C3.94732 11.7598 4 11.6326 4 11.5C4 11.3674 3.94732 11.2402 3.85355 11.1464C3.75979 11.0527 3.63261 11 3.5 11Z"
      fill="currentColor"
    />
    <path
      d="M6.85002 5.18144C6.78805 5.10177 6.70208 5.04416 6.60483 5.01715C6.50757 4.99013 6.40421 4.99514 6.31002 5.03144C6.21214 5.07132 6.1294 5.14119 6.07371 5.23102C6.01801 5.32086 5.99221 5.42603 6.00002 5.53144V12.5314C6.00052 12.6302 6.03022 12.7265 6.08539 12.8084C6.14055 12.8902 6.21872 12.9539 6.31002 12.9914C6.37257 13.0056 6.43748 13.0056 6.50002 12.9914C6.5656 12.9922 6.63062 12.9793 6.6909 12.9535C6.75117 12.9276 6.80538 12.8895 6.85002 12.8414L8.71002 11.0314H11.5C11.5987 11.0309 11.6951 11.0012 11.777 10.9461C11.8588 10.8909 11.9225 10.8127 11.96 10.7214C12.0009 10.6313 12.0122 10.5306 11.9925 10.4336C11.9727 10.3367 11.9229 10.2484 11.85 10.1814L6.85002 5.18144Z"
      fill="currentColor"
    />
  </svg>
);

interface SelectModeAffordancesProps {
  /** True while select mode is armed. Each false -> true edge replays both cues. */
  active: boolean;
  /** Live tagged selectable elements (read at pulse time, after they are stamped). */
  getElements: () => readonly GlowSourceElement[];
}

/**
 * One-shot cues shown each time select mode is armed, so a user who has never
 * used it can tell the canvas just became selectable:
 *   - a "Select any element on screen" toast (auto-dismisses, closable), and
 *   - a brief soft glow over every selectable element.
 * Both are purely visual and never intercept pointer input, so they cannot get
 * in the way of the marquee. Rendered into document.body because the plugin
 * canvas can sit inside a transformed ancestor, which would otherwise turn
 * `position: fixed` into container-relative positioning.
 */
export const SelectModeAffordances: React.FC<SelectModeAffordancesProps> = ({
  active,
  getElements,
}) => {
  const [showHint, setShowHint] = useState(false);
  const [boxes, setBoxes] = useState<GlowBox[]>([]);
  const [glowOn, setGlowOn] = useState(false);
  const getElementsRef = useRef(getElements);
  getElementsRef.current = getElements;

  useEffect(() => {
    if (!active || typeof window === 'undefined') {
      setShowHint(false);
      setGlowOn(false);
      setBoxes([]);
      return undefined;
    }
    setShowHint(true);
    const timers: number[] = [];
    let raf = 0;
    // Tagging happens in an effect that runs alongside this one, so measure a
    // couple of frames later when every selectable carries its real box. The
    // double rAF also lets the transparent start frame paint before fading in.
    raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        setBoxes(
          collectGlowBoxes(getElementsRef.current(), {
            width: window.innerWidth,
            height: window.innerHeight,
          })
        );
        setGlowOn(true);
      });
    });
    timers.push(window.setTimeout(() => setShowHint(false), HINT_VISIBLE_MS));
    timers.push(window.setTimeout(() => setGlowOn(false), GLOW_HOLD_MS));
    timers.push(window.setTimeout(() => setBoxes([]), GLOW_CLEAR_MS));
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [active]);

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <>
      {boxes.length > 0 && (
        <div className="mv-select-glow-layer" aria-hidden="true">
          {boxes.map((b, i) => (
            <div
              key={i}
              className={`mv-select-glow${glowOn ? ' mv-select-glow--on' : ''}`}
              style={{ left: b.left, top: b.top, width: b.width, height: b.height }}
            />
          ))}
        </div>
      )}
      <div
        role="status"
        className={`mv-select-hint${showHint ? ' mv-select-hint--visible' : ''}`}
        // Kept mounted so the status live region announces the text on change,
        // and so the fade-out can play; hidden from AT and input when not shown.
        aria-hidden={!showHint}
      >
        <span className="mv-select-hint__icon">{CURSOR_ICON}</span>
        <span>Select any element on screen</span>
        <button
          type="button"
          className="mv-select-hint__dismiss"
          aria-label="Dismiss"
          tabIndex={showHint ? 0 : -1}
          onClick={() => setShowHint(false)}
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path
              d="M2 2l8 8M10 2l-8 8"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
    </>,
    document.body
  );
};
