/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Bridge between the shipped useVibeEdit engine and the vendored vibes-ui
 * composer. The Storybook prototype (DesignMode.tsx) wired the composer to a
 * DesignModeProvider that owned its own selection engine; here we keep the
 * shipped engine (marquee selection + SelectionGraph + SUBMIT_EDIT handoff) and
 * only lift the presentational bits the composer needs out of that prototype:
 *
 *   - CURSOR_ICON            — the Select-to-Edit glyph used in the review header.
 *   - ProcessingPulseOverlay — the post-Send shimmer + "Edit successful" pill,
 *     re-authored to be PROP-DRIVEN (the engine owns the processing/success
 *     state and a snapshot DOM registry) instead of reading useDesignMode().
 *   - ensureProcessingPulseStyle — installs the shimmer/confirmation keyframes.
 *
 * All of it is VS-Code-only: this module is only imported by ComposerEditPanel,
 * which the engine loads lazily behind isVsCodeHost() so the classic web /
 * Builder Central path never bundles it.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ThumbsUp, ThumbsDown } from 'lucide-react';

/**
 * Toggle glyph: pointer/cursor arrow inside a rounded frame — the design's
 * Select-to-Edit icon. Rendered in the composer's review header. Verbatim from
 * the prototype (DesignMode.tsx > CURSOR_ICON).
 */
export const CURSOR_ICON = (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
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
      d="M6.85002 5.18144C6.78805 5.10177 6.70208 5.04416 6.60483 5.01715C6.50757 4.99013 6.40421 4.99514 6.31002 5.03144C6.21214 5.07132 6.1294 5.14119 6.07371 5.23102C6.01801 5.32086 5.99221 5.42603 6.00002 5.53144V12.5314C6.00052 12.6302 6.03022 12.7265 6.08539 12.8084C6.14055 12.8902 6.21872 12.9539 6.31002 12.9914C6.37257 13.0056 6.43748 13.0056 6.50002 12.9914C6.5656 12.9922 6.63062 12.9793 6.6909 12.9535C6.75117 12.9276 6.80538 12.8895 6.85002 12.8414L8.71002 11.0314H11.5C11.5987 11.0309 11.6951 11.0012 11.777 10.9461C11.8588 10.8909 11.9225 10.8127 11.96 10.7214C12.0009 10.6313 12.0122 10.5306 11.9925 10.4336C11.9727 10.3367 11.9229 10.2484 11.85 10.1814L6.85002 5.18144ZM8.50002 10.0314C8.43445 10.0306 8.36943 10.0436 8.30915 10.0694C8.24888 10.0952 8.19467 10.1334 8.15002 10.1814L7.00002 11.3214V6.74144L10.29 10.0314H8.50002Z"
      fill="currentColor"
    />
  </svg>
);

/**
 * Inject the shimmer / confirmation keyframes once. Verbatim from the prototype
 * (DesignMode.tsx > ensureProcessingPulseStyle) — the ProcessingPulseOverlay
 * inline styles reference these `vmv-*` animation names.
 */
function ensureProcessingPulseStyle(): void {
  if (typeof document === 'undefined') {
    return;
  }
  if (document.getElementById('vmv-processing-pulse')) {
    return;
  }
  const style = document.createElement('style');
  style.id = 'vmv-processing-pulse';
  style.textContent = `
@keyframes vmv-processing-shimmer {
  from { background-position: 200% 0; }
  to   { background-position: -200% 0; }
}
@keyframes vmv-processing-in {
  from { opacity: 0; }
  to   { opacity: 1; }
}
@keyframes vmv-processing-out {
  from { opacity: 1; }
  to   { opacity: 0; }
}
@keyframes vmv-success-in {
  from { opacity: 0; transform: translateY(-2px) scale(0.96); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}
`;
  document.head.appendChild(style);
}

interface ProcessingBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Small thumbs button for the confirmation pill's rating affordance. */
function FeedbackButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-tooltip={label}
      onClick={onClick}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 24,
        height: 24,
        padding: 0,
        border: 'none',
        borderRadius: 6,
        background: 'transparent',
        color: 'inherit',
        cursor: 'pointer',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = 'rgba(255, 255, 255, 0.18)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'transparent';
      }}
    >
      {children}
    </button>
  );
}

/** Blue accent (inline variant) used by the shimmer + confirmation treatment. */
const ACCENT_RGB = '55, 148, 255';

export interface ProcessingPulseOverlayProps {
  /**
   * Snapshot of the submitted elements' live DOM nodes (id -> element), captured
   * by the engine at Send time — BEFORE it clears the selection (which tears down
   * the engine's own live tag map). Re-measured every frame so the treatment
   * tracks canvas pan/zoom.
   */
  registry: Map<string, HTMLElement>;
  /** Ids currently shimmering (agent working). */
  processingIds: string[];
  /** Ids currently confirmed ("Edit successful"). */
  successIds: string[];
  /** Dismiss the success confirmation (outside click / after rating). */
  clearSuccess: () => void;
}

/**
 * Post-Send visual confirmation, VS-Code-only: a white shimmer sweeps the
 * submitted elements while the agent works, then flips to a single "Edit
 * successful" pill (with thumbs rating) anchored to the first element. Adapted
 * from the prototype's ProcessingPulseOverlay — same look and per-frame
 * re-measure, but reads its state from props (the engine) instead of
 * useDesignMode(), and re-themes the pill onto the composer's CSS tokens.
 */
export function ProcessingPulseOverlay({
  registry,
  processingIds,
  successIds,
  clearSuccess,
}: ProcessingPulseOverlayProps) {
  const [boxes, setBoxes] = useState<ProcessingBox[]>([]);
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const dismissTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    ensureProcessingPulseStyle();
  }, []);

  // Reset the rating whenever a fresh confirmation appears (or is dismissed).
  useEffect(() => {
    if (successIds.length === 0) {
      setFeedback(null);
    }
  }, [successIds]);

  // The confirmation sticks around for the user to rate it. Dismiss on a click
  // anywhere outside the pill. Capture phase: the overlay wrapper is
  // pointer-events:none so the click lands on the canvas beneath, and capturing
  // lets us intercept it before that handler runs.
  useEffect(() => {
    if (successIds.length === 0) {
      return;
    }
    const handler = (event: MouseEvent) => {
      if (pillRef.current?.contains(event.target as Node)) {
        return;
      }
      clearSuccess();
    };
    document.addEventListener('mousedown', handler, true);
    return () => document.removeEventListener('mousedown', handler, true);
  }, [successIds, clearSuccess]);

  useEffect(
    () => () => {
      if (dismissTimeoutRef.current) {
        clearTimeout(dismissTimeoutRef.current);
      }
    },
    []
  );

  // Record the rating, then let it read for a beat before clearing.
  const rate = useCallback(
    (value: 'up' | 'down') => {
      setFeedback(value);
      if (dismissTimeoutRef.current) {
        clearTimeout(dismissTimeoutRef.current);
      }
      dismissTimeoutRef.current = setTimeout(() => {
        clearSuccess();
        dismissTimeoutRef.current = null;
      }, 900);
    },
    [clearSuccess]
  );

  const phase =
    processingIds.length > 0 ? 'processing' : successIds.length > 0 ? 'success' : 'idle';

  // Whichever phase is live drives the same per-frame re-measure of the
  // elements' live DOM nodes, so the overlay tracks canvas pan/zoom instead of
  // freezing where each box was at Send time.
  useEffect(() => {
    const activeIds = processingIds.length > 0 ? processingIds : successIds;
    if (activeIds.length === 0) {
      setBoxes((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    let raf = 0;
    const measure = () => {
      const next: ProcessingBox[] = [];
      activeIds.forEach((id) => {
        const node = registry.get(id);
        if (!node) {
          return;
        }
        const rect = node.getBoundingClientRect();
        if (rect.width > 0 || rect.height > 0) {
          next.push({ id, x: rect.left, y: rect.top, width: rect.width, height: rect.height });
        }
      });
      setBoxes(next);
      raf = requestAnimationFrame(measure);
    };
    raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [processingIds, successIds, registry]);

  if (boxes.length === 0 || phase === 'idle') {
    return null;
  }

  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 9998 }}>
      {boxes.map((box) => (
        <div
          key={box.id}
          style={{
            position: 'absolute',
            left: box.x,
            top: box.y,
            width: box.width,
            height: box.height,
            borderRadius: 6,
            overflow: phase === 'processing' ? 'hidden' : 'visible',
            border: `1px solid rgb(${ACCENT_RGB})`,
            backgroundColor:
              phase === 'success' ? `rgba(${ACCENT_RGB}, 0.06)` : `rgba(${ACCENT_RGB}, 0.1)`,
            boxShadow: `0 0 0 1px rgba(${ACCENT_RGB}, 0.35), 0 0 12px rgba(${ACCENT_RGB}, 0.35)`,
            // Shimmer phase: fade in on Send, hold, then fade out just before the
            // success swap. Success phase: hold the highlight while the pill shows.
            animation:
              phase === 'processing'
                ? 'vmv-processing-in 180ms ease-out, vmv-processing-out 400ms ease-in 3200ms forwards'
                : 'vmv-processing-in 160ms ease-out',
          }}
        >
          {phase === 'processing' ? (
            /* Skeleton-style white shimmer sweeping across the surface. */
            <div
              style={{
                position: 'absolute',
                inset: 0,
                backgroundImage:
                  'linear-gradient(100deg, rgba(255,255,255,0) 40%, rgba(255,255,255,0.5) 50%, rgba(255,255,255,0) 60%)',
                backgroundSize: '200% 100%',
                backgroundRepeat: 'no-repeat',
                animation: 'vmv-processing-shimmer 1.6s linear infinite',
              }}
            />
          ) : null}
        </div>
      ))}

      {/* Single confirmation pill for the whole edit — anchored to the right of
          the first selected element. Persists until the user rates it or clicks
          elsewhere; pointer-events re-enabled so the thumbs are clickable. */}
      {phase === 'success' ? (
        <div
          ref={pillRef}
          className="vibes-scope"
          style={{
            position: 'absolute',
            left: boxes[0].x + boxes[0].width + 12,
            top: boxes[0].y,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            height: 40,
            padding: '0 12px',
            borderRadius: 20,
            backgroundColor: 'var(--color-primary-action)',
            color: 'var(--color-primary-action-foreground)',
            boxShadow: 'var(--shadow-lg)',
            fontFamily: 'inherit',
            fontSize: 13,
            fontWeight: 500,
            whiteSpace: 'nowrap',
            pointerEvents: 'auto',
            animation: 'vmv-success-in 200ms ease-out',
          }}
        >
          <Check size={15} strokeWidth={3} style={{ flexShrink: 0 }} />
          <span>{feedback ? 'Thanks for the feedback' : 'Edit successful'}</span>
          {feedback ? null : (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, marginLeft: 2 }}>
              <FeedbackButton label="Good result" onClick={() => rate('up')}>
                <ThumbsUp size={14} style={{ flexShrink: 0 }} />
              </FeedbackButton>
              <FeedbackButton label="Bad result" onClick={() => rate('down')}>
                <ThumbsDown size={14} style={{ flexShrink: 0 }} />
              </FeedbackButton>
            </span>
          )}
        </div>
      ) : null}
    </div>
  );
}
