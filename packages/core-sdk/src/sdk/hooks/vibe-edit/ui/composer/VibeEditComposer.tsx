/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * VibeEditComposer — the VS Code vibe-edit "Select to Edit" composer: a
 * bottom-docked card with a "N selected" header, @element chips inline with the
 * instruction, an inline error + draft-restore retry, a "Send to Agent" CTA, and
 * an applying pulse around the just-sent elements. Looks and behaves like the
 * Agentforce Vibes select-to-edit composer.
 *
 * Self-contained and dependency-free (React only), styled with the VS Code
 * theme variables so it follows the active theme. The engine
 * (useVibeEdit) stays the single source of truth for WHAT is selected; this
 * component only renders that selection and reports edits and chip-deletes back.
 *
 * Lazily imported for the VS Code host only — the classic web / Builder-Central
 * path renders VibeEditPanel and never fetches this chunk.
 */

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ChatTarget } from '../../../../webviewMessageTypes.js';
import { AGENTFORCE_ICON_PATHS, SELECT_ICON_PATHS } from './iconPaths.js';
import {
  clampComposerPosition,
  positionComposerByAnchor,
  type ComposerPosition,
  type ComposerRect,
} from './composerPlacement.js';
import './VibeEditComposer.css';
import { sdkT } from '../../../../i18n/messages';

/** One selected element, as the engine hands it to the composer. */
export interface VibeEditComposerElement {
  /** Stable element id — the same `data-mv-id` the plugin rendered. */
  id: string;
  /** Semantic kind ('object' | 'field' | 'region' | …), plugin-defined. */
  elementType: string;
  /** Human-readable name shown in the composer's @mention chip. */
  label: string;
  /** Structured payload surfaced to the agent (the element's SpatialContext). */
  data: Record<string, unknown>;
}

export interface VibeEditComposerProps {
  /** The engine's current selection. */
  elements: VibeEditComposerElement[];
  /** Whether select-mode is active. */
  active: boolean;
  /** Resolve a selected element's live DOM node — for the applying pulse. */
  nodeFor: (id: string) => HTMLElement | null | undefined;
  /**
   * Dispatch the edit with the (possibly chip-trimmed) element ids, the
   * instruction and the chat routing. Resolve on a successful handoff — return
   * `{ chatId }` to route later edits into the same chat. Reject to drive the
   * inline error and draft-restored retry.
   */
  onEdit: (
    elementIds: string[],
    instruction: string,
    chatTarget: ChatTarget
  ) => Promise<void | { chatId?: string; chatLabel?: string }>;
  /** Drop one element from the engine's selection (chip ✕ / close). */
  onDeselect: (id: string) => void;
  /** Called after a successful send, e.g. to return focus to the select toggle. */
  onSent?: () => void;
  /**
   * Called when a user action empties the selection and dismisses the card
   * (Escape, Exit, or removing the last chip). Lets the host move focus back to
   * the select toggle so it never falls to document.body (WCAG 2.4.3).
   */
  onClose?: () => void;
  /**
   * Reports whether the user has a non-empty draft while a selection is showing.
   * Only the boolean leaves the composer (never the text); used for abandon
   * telemetry.
   */
  onDraftChange?: (hasText: boolean) => void;
}

type Phase = 'idle' | 'applying' | 'error';

interface PulseRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function SelectIcon(): React.ReactElement {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      {SELECT_ICON_PATHS.map((d) => (
        <path key={d} d={d} fill="currentColor" />
      ))}
    </svg>
  );
}

function AgentforceIcon(): React.ReactElement {
  return (
    <svg
      width="40"
      height="48"
      viewBox="0 0 40 48.3291"
      preserveAspectRatio="xMidYMid meet"
      overflow="visible"
      fill="none"
      aria-hidden="true"
    >
      {AGENTFORCE_ICON_PATHS.map((d) => (
        <path key={d} d={d} fill="currentColor" />
      ))}
    </svg>
  );
}

/** Lucide-style stroke glyph (24x24, 2px round stroke). */
function StrokeIcon({
  size,
  className,
  children,
}: {
  size: number;
  className?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const CloseGlyph = (
  <>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </>
);

const MoveGlyph = (
  <>
    <circle cx="8" cy="6" r="1" fill="currentColor" stroke="none" />
    <circle cx="16" cy="6" r="1" fill="currentColor" stroke="none" />
    <circle cx="8" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="16" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="8" cy="18" r="1" fill="currentColor" stroke="none" />
    <circle cx="16" cy="18" r="1" fill="currentColor" stroke="none" />
  </>
);

function rectOf(rect: DOMRect | DOMRectReadOnly): ComposerRect {
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

function viewportRect(): ComposerRect {
  return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
}

/**
 * Applying pulse: a themed, pulsing outline around each just-sent element. It
 * measures the nodes every frame (they may scroll/zoom with the canvas) and
 * keeps its own id snapshot so it survives the engine clearing the selection.
 */
function ApplyingPulse({
  ids,
  nodeFor,
}: {
  ids: string[];
  nodeFor: (id: string) => HTMLElement | null | undefined;
}): React.ReactElement | null {
  const [rects, setRects] = useState<PulseRect[]>([]);

  useEffect(() => {
    let frame = 0;
    const tick = (): void => {
      const next: PulseRect[] = [];
      for (const id of ids) {
        const node = nodeFor(id);
        if (!node) {
          continue;
        }
        const r = node.getBoundingClientRect();
        next.push({ id, x: r.x, y: r.y, width: r.width, height: r.height });
      }
      setRects((prev) =>
        prev.length === next.length &&
        prev.every(
          (p, i) =>
            p.id === next[i].id &&
            p.x === next[i].x &&
            p.y === next[i].y &&
            p.width === next[i].width &&
            p.height === next[i].height
        )
          ? prev
          : next
      );
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ids, nodeFor]);

  if (rects.length === 0) {
    return null;
  }
  return (
    <div className="vibe-edit-composer__pulse-layer" aria-hidden="true">
      {rects.map((r) => (
        <div
          key={r.id}
          className="vibe-edit-composer__pulse"
          style={{ left: r.x, top: r.y, width: r.width, height: r.height }}
        />
      ))}
    </div>
  );
}

export default function VibeEditComposer({
  elements,
  nodeFor,
  onEdit,
  onDeselect,
  onSent,
  onClose,
  onDraftChange,
}: VibeEditComposerProps): React.ReactElement | null {
  const [draft, setDraft] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [sendError, setSendError] = useState('');
  const [pulseIds, setPulseIds] = useState<string[]>([]);
  // Polite screen-reader confirmation; lives outside the card, which unmounts on success.
  const [status, setStatus] = useState('');
  const textRef = useRef<HTMLSpanElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<ComposerPosition | null>(null);
  const positionRef = useRef<ComposerPosition | null>(null);
  const [showMoveControls, setShowMoveControls] = useState(false);
  const moveControlsId = useId();
  const manuallyPositionedRef = useRef(false);
  const anchoredElementIdRef = useRef<string | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    position: ComposerPosition;
    wasManuallyPositioned: boolean;
    moved: boolean;
  } | null>(null);
  const suppressMoveHandleClickRef = useRef(false);
  // Follow-up edits in the same session continue the first edit's chat.
  const chatRef = useRef<{ id: string; label: string } | null>(null);
  const sendingRef = useRef(false);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const count = elements.length;
  const hasSelection = count > 0;
  const applying = phase === 'applying';
  const canSend = hasSelection && draft.trim().length > 0 && !applying;

  // Tell the owner whether a draft is in progress (boolean only, never the text).
  const draftHasText = hasSelection && draft.trim().length > 0;
  useEffect(() => {
    onDraftChange?.(draftHasText);
  }, [draftHasText, onDraftChange]);

  const setBoundedPosition = useCallback((next: ComposerPosition): void => {
    const card = cardRef.current;
    if (!card) {
      return;
    }
    const bounded = clampComposerPosition(
      next,
      rectOf(card.getBoundingClientRect()),
      viewportRect()
    );
    positionRef.current = bounded;
    setPosition((current) =>
      current && current.left === bounded.left && current.top === bounded.top ? current : bounded
    );
  }, []);

  // The composer and graph can be siblings, so use fixed viewport coordinates
  // rather than assuming they share an offset parent.
  useLayoutEffect(() => {
    if (!hasSelection) {
      manuallyPositionedRef.current = false;
      positionRef.current = null;
      setPosition(null);
      setShowMoveControls(false);
      return undefined;
    }
    const card = cardRef.current;
    if (!card) {
      return undefined;
    }
    const anchoredElementId = elements[0].id;
    if (anchoredElementIdRef.current !== anchoredElementId) {
      anchoredElementIdRef.current = anchoredElementId;
      manuallyPositionedRef.current = false;
    }
    const update = (): void => {
      if (manuallyPositionedRef.current) {
        if (positionRef.current) {
          setBoundedPosition(positionRef.current);
        }
        return;
      }
      const anchor = nodeFor(elements[0].id);
      if (!anchor) {
        return;
      }
      const next = positionComposerByAnchor(
        rectOf(anchor.getBoundingClientRect()),
        rectOf(card.getBoundingClientRect()),
        viewportRect()
      );
      positionRef.current = next;
      setPosition((current) =>
        current && current.left === next.left && current.top === next.top ? current : next
      );
    };
    update();
    // Panning and zooming update the anchor's viewport rect without resizing it.
    // Coalesce real interaction events into one layout read instead of polling
    // every animation frame while the composer is idle.
    let frame = 0;
    const scheduleUpdate = (): void => {
      if (frame === 0) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          update();
        });
      }
    };
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('scroll', scheduleUpdate, true);
    window.addEventListener('pointermove', scheduleUpdate, true);
    window.addEventListener('wheel', scheduleUpdate, true);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(card);
    observer?.observe(nodeFor(elements[0].id) ?? card);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('scroll', scheduleUpdate, true);
      window.removeEventListener('pointermove', scheduleUpdate, true);
      window.removeEventListener('wheel', scheduleUpdate, true);
      observer?.disconnect();
    };
  }, [elements, hasSelection, nodeFor, setBoundedPosition]);

  const nudgeComposer = useCallback(
    (x: number, y: number): void => {
      manuallyPositionedRef.current = true;
      const current = positionRef.current ?? { left: 12, top: 12 };
      setBoundedPosition({ left: current.left + x, top: current.top + y });
    },
    [setBoundedPosition]
  );

  const handleMovePointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>): void => {
      if (e.button !== 0) {
        return;
      }
      const card = cardRef.current;
      if (!card) {
        return;
      }
      const rect = rectOf(card.getBoundingClientRect());
      const wasManuallyPositioned = manuallyPositionedRef.current;
      const current = positionRef.current ?? { left: rect.left, top: rect.top };
      setBoundedPosition(current);
      dragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        position: current,
        wasManuallyPositioned,
        moved: false,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.focus();
      e.preventDefault();
      e.stopPropagation();
    },
    [setBoundedPosition]
  );

  const handleMovePointer = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>): void => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) {
        return;
      }
      if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 3) {
        manuallyPositionedRef.current = true;
        drag.moved = true;
      }
      setBoundedPosition({
        left: drag.position.left + e.clientX - drag.startX,
        top: drag.position.top + e.clientY - drag.startY,
      });
      e.preventDefault();
      e.stopPropagation();
    },
    [setBoundedPosition]
  );

  const finishMove = useCallback((e: React.PointerEvent<HTMLButtonElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) {
      return;
    }
    dragRef.current = null;
    suppressMoveHandleClickRef.current = drag.moved;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

  const cancelMove = useCallback((e: React.PointerEvent<HTMLButtonElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) {
      return;
    }
    dragRef.current = null;
    manuallyPositionedRef.current = drag.wasManuallyPositioned;
    positionRef.current = drag.position;
    setPosition(drag.position);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

  const handleMoveKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>): void => {
      const step = e.shiftKey ? 32 : 16;
      const offsets: Record<string, ComposerPosition> = {
        ArrowLeft: { left: -step, top: 0 },
        ArrowRight: { left: step, top: 0 },
        ArrowUp: { left: 0, top: -step },
        ArrowDown: { left: 0, top: step },
      };
      const offset = offsets[e.key];
      if (offset) {
        e.preventDefault();
        nudgeComposer(offset.left, offset.top);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        const drag = dragRef.current;
        if (drag) {
          manuallyPositionedRef.current = drag.wasManuallyPositioned;
          positionRef.current = drag.position;
          setPosition(drag.position);
          dragRef.current = null;
        }
        setShowMoveControls(false);
      }
    },
    [nudgeComposer]
  );

  // Focus the instruction field whenever a selection brings the composer up.
  useEffect(() => {
    if (hasSelection) {
      textRef.current?.focus();
    }
  }, [hasSelection]);

  const clearDraft = useCallback((): void => {
    setDraft('');
    if (textRef.current) {
      textRef.current.textContent = '';
    }
  }, []);

  const send = useCallback(async (): Promise<void> => {
    // `phase` updates asynchronously, so a second Enter in the same tick would
    // still pass `canSend`; the ref closes that window synchronously.
    if (!canSend || sendingRef.current) {
      return;
    }
    sendingRef.current = true;
    const instruction = draft.trim();
    const ids = elements.map((e) => e.id);
    const chatTarget: ChatTarget = chatRef.current
      ? { kind: 'existing', id: chatRef.current.id, label: chatRef.current.label }
      : { kind: 'new' };
    setPhase('applying');
    setPulseIds(ids);
    try {
      const result = await onEdit(ids, instruction, chatTarget);
      if (result && result.chatId) {
        chatRef.current = { id: result.chatId, label: result.chatLabel ?? 'Edits' };
      }
      if (mountedRef.current) {
        clearDraft();
        setPhase('idle');
        setSendError('');
        setStatus(sdkT('composer.statusSent'));
        onSent?.();
      }
    } catch (error) {
      // Keep the draft and selection so the user can correct the issue or retry.
      if (mountedRef.current) {
        setPulseIds([]);
        setSendError(
          error instanceof Error && error.message.length > 0
            ? error.message
            : sdkT('composer.sendFailed')
        );
        setPhase('error');
      }
    } finally {
      sendingRef.current = false;
    }
  }, [canSend, clearDraft, draft, elements, onEdit, onSent]);

  // The text field is non-editable while applying, which drops focus; put it
  // back so a failed send can be retried from the keyboard.
  useEffect(() => {
    if (phase === 'error') {
      textRef.current?.focus();
    }
  }, [phase]);

  // The confirmation is transient; clear it so a later send re-announces.
  useEffect(() => {
    if (!status) {
      return undefined;
    }
    const t = setTimeout(() => setStatus(''), 4000);
    return () => clearTimeout(t);
  }, [status]);

  // The pulse is a brief confirmation of acceptance, then fades out.
  useEffect(() => {
    if (phase !== 'idle' || pulseIds.length === 0) {
      return undefined;
    }
    const t = setTimeout(() => setPulseIds([]), 1200);
    return () => clearTimeout(t);
  }, [phase, pulseIds]);

  // Clear the whole selection (Escape / Exit). Emptying unmounts the card, so
  // hand focus back to the select toggle before it falls to document.body.
  const dismiss = (): void => {
    elements.forEach((el) => onDeselect(el.id));
    onClose?.();
  };

  // Drop one chip and tell screen readers, since the selection changes silently.
  // Removing the last chip empties the selection and unmounts the card, so it
  // restores focus like the other close paths; otherwise focus stays in the card.
  const removeElement = (el: VibeEditComposerElement): void => {
    onDeselect(el.id);
    setStatus(sdkT('composer.removed', { label: el.label, count: count - 1 }));
    if (count === 1) {
      onClose?.();
    }
  };

  const onInput = (e: React.FormEvent<HTMLSpanElement>): void => {
    setDraft(e.currentTarget.textContent ?? '');
    if (phase === 'error') {
      setSendError('');
      setPhase('idle');
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLSpanElement>): void => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      dismiss();
    } else if (e.key === 'Backspace' && draft.length === 0 && count > 0) {
      // Backspace at the start removes the last chip, like a mention token.
      e.preventDefault();
      removeElement(elements[count - 1]);
    }
  };

  // Clicking the empty area of the editable focuses the text run.
  const focusText = (e: React.MouseEvent<HTMLDivElement>): void => {
    if (e.target === e.currentTarget) {
      textRef.current?.focus();
    }
  };

  return (
    <>
      <span className="vibe-edit-composer__sr-only" role="status" aria-live="polite">
        {status}
      </span>
      {pulseIds.length > 0 && <ApplyingPulse ids={pulseIds} nodeFor={nodeFor} />}
      {hasSelection && (
        <div
          className={`vibe-edit-composer${position ? ' vibe-edit-composer--positioned' : ''}`}
          role="dialog"
          aria-label={sdkT('composer.dialog')}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          style={position ? { left: position.left, top: position.top } : undefined}
        >
          <div ref={cardRef} className="vibe-edit-composer__card">
            <div className="vibe-edit-composer__header">
              <span className="vibe-edit-composer__title">
                <span className="vibe-edit-composer__title-icon">
                  <SelectIcon />
                </span>
                <span className="vibe-edit-composer__title-text">{count} selected</span>
              </span>
              <span className="vibe-edit-composer__header-actions">
                <button
                  type="button"
                  className="vibe-edit-composer__icon-button vibe-edit-composer__icon-button--sm vibe-edit-composer__move-handle"
                  aria-label={sdkT('composer.move')}
                  aria-expanded={showMoveControls}
                  aria-controls={showMoveControls ? moveControlsId : undefined}
                  title={sdkT('composer.moveHint')}
                  onClick={() => {
                    if (suppressMoveHandleClickRef.current) {
                      suppressMoveHandleClickRef.current = false;
                      return;
                    }
                    setShowMoveControls((visible) => !visible);
                  }}
                  onPointerDown={handleMovePointerDown}
                  onPointerMove={handleMovePointer}
                  onPointerUp={finishMove}
                  onPointerCancel={cancelMove}
                  onLostPointerCapture={cancelMove}
                  onKeyDown={handleMoveKeyDown}
                  disabled={applying}
                >
                  <StrokeIcon size={16}>{MoveGlyph}</StrokeIcon>
                </button>
                <button
                  type="button"
                  className="vibe-edit-composer__icon-button vibe-edit-composer__icon-button--sm"
                  aria-label={sdkT('composer.exit')}
                  title={sdkT('composer.exitTitle')}
                  onClick={dismiss}
                  disabled={applying}
                >
                  <StrokeIcon size={16}>{CloseGlyph}</StrokeIcon>
                </button>
              </span>
            </div>

            {showMoveControls && (
              <div
                id={moveControlsId}
                className="vibe-edit-composer__move-controls"
                role="group"
                aria-label={sdkT('composer.moveControls')}
              >
                <button
                  type="button"
                  onClick={() => nudgeComposer(0, -16)}
                  aria-label={sdkT('composer.up')}
                >
                  Up
                </button>
                <button
                  type="button"
                  onClick={() => nudgeComposer(-16, 0)}
                  aria-label={sdkT('composer.left')}
                >
                  Left
                </button>
                <button
                  type="button"
                  onClick={() => nudgeComposer(16, 0)}
                  aria-label={sdkT('composer.right')}
                >
                  Right
                </button>
                <button
                  type="button"
                  onClick={() => nudgeComposer(0, 16)}
                  aria-label={sdkT('composer.down')}
                >
                  Down
                </button>
              </div>
            )}

            {phase === 'error' && (
              <div className="vibe-edit-composer__error" role="alert">
                {sendError}
              </div>
            )}

            <div className="vibe-edit-composer__panel">
              <div className="vibe-edit-composer__input-container">
                <div className="vibe-edit-composer__editable" onClick={focusText}>
                  {elements.map((el) => (
                    <span
                      key={el.id}
                      className="vibe-edit-composer__chip"
                      role="group"
                      aria-label={el.label}
                      title={el.label}
                    >
                      <button
                        type="button"
                        className="vibe-edit-composer__chip-icon-wrap"
                        aria-label={sdkT('composer.removeChip', { label: el.label })}
                        onClick={() => removeElement(el)}
                        disabled={applying}
                      >
                        <StrokeIcon size={12} className="vibe-edit-composer__chip-icon">
                          <path d="M16 18l6-6-6-6" />
                          <path d="M8 6l-6 6 6 6" />
                        </StrokeIcon>
                        <StrokeIcon size={12} className="vibe-edit-composer__chip-x">
                          {CloseGlyph}
                        </StrokeIcon>
                      </button>
                      <span className="vibe-edit-composer__chip-label">{el.label}</span>
                    </span>
                  ))}
                  <span
                    ref={textRef}
                    className="vibe-edit-composer__text"
                    contentEditable={applying ? false : 'plaintext-only'}
                    suppressContentEditableWarning
                    role="textbox"
                    aria-multiline="true"
                    aria-label={sdkT('composer.describe')}
                    aria-busy={applying || undefined}
                    onInput={onInput}
                    onKeyDown={onKeyDown}
                  />
                  {draft.length === 0 && (
                    <span className="vibe-edit-composer__placeholder" aria-hidden="true">
                      {sdkT('composer.describe')}
                    </span>
                  )}
                </div>
                <div className="vibe-edit-composer__footer">
                  <div className="vibe-edit-composer__controls">
                    <button
                      type="button"
                      className="vibe-edit-composer__send"
                      disabled={!canSend}
                      onClick={() => void send()}
                      aria-label={sdkT('composer.send')}
                      title={
                        chatRef.current ? sdkT('composer.sendExisting') : sdkT('composer.sendNew')
                      }
                    >
                      <span className="vibe-edit-composer__send-icon">
                        <AgentforceIcon />
                      </span>
                      {sdkT('composer.send')}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
