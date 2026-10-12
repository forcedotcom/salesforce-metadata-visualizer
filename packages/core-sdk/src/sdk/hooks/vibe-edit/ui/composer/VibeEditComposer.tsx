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
 * an applying pulse around the just-sent elements.
 *
 * Self-contained and dependency-free (React only), styled with the host design
 * system's `--mv-*` tokens so it follows the VS Code theme. The engine
 * (useVibeEdit) stays the single source of truth for WHAT is selected; this
 * component only renders that selection and reports edits and chip-deletes back.
 *
 * Lazily imported for the VS Code host only — the classic web / Builder-Central
 * path renders VibeEditPanel and never fetches this chunk.
 */

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChatTarget } from '../../../../webviewMessageTypes.js';
import './VibeEditComposer.css';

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
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2 5V3a1 1 0 0 1 1-1h2M11 2h2a1 1 0 0 1 1 1v2M14 11v2a1 1 0 0 1-1 1h-2M5 14H3a1 1 0 0 1-1-1v-2"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path d="M7 7l5.5 2.2-2.2.9-.9 2.2L7 7z" fill="currentColor" />
    </svg>
  );
}

function SendIcon(): React.ReactElement {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M14.5 1.5L7 9M14.5 1.5L10 14.5l-3-5.5-5.5-3L14.5 1.5z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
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
}: VibeEditComposerProps): React.ReactElement | null {
  const [draft, setDraft] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [pulseIds, setPulseIds] = useState<string[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Follow-up edits in the same session continue the first edit's chat.
  const chatRef = useRef<{ id: string; label: string } | null>(null);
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

  // Focus the instruction field whenever a selection brings the composer up.
  useEffect(() => {
    if (hasSelection) {
      textareaRef.current?.focus();
    }
  }, [hasSelection]);

  // Grow the textarea with its content (capped by CSS max-height).
  useLayoutEffect(() => {
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = 'auto';
      ta.style.height = `${ta.scrollHeight}px`;
    }
  }, [draft, hasSelection]);

  const send = useCallback(async (): Promise<void> => {
    if (!canSend) {
      return;
    }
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
        setDraft('');
        setPhase('idle');
      }
    } catch {
      // Keep the draft and selection so the user can retry.
      if (mountedRef.current) {
        setPulseIds([]);
        setPhase('error');
      }
    }
  }, [canSend, draft, elements, onEdit]);

  // The pulse is a brief confirmation of acceptance, then fades out.
  useEffect(() => {
    if (phase !== 'idle' || pulseIds.length === 0) {
      return undefined;
    }
    const t = setTimeout(() => setPulseIds([]), 1200);
    return () => clearTimeout(t);
  }, [phase, pulseIds]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      elements.forEach((el) => onDeselect(el.id));
    }
  };

  return (
    <>
      {pulseIds.length > 0 && <ApplyingPulse ids={pulseIds} nodeFor={nodeFor} />}
      {hasSelection && (
        <div
          className="vibe-edit-composer"
          role="dialog"
          aria-label="Edit selected metadata with the agent"
        >
          <div className="vibe-edit-composer__header">
            <span className="vibe-edit-composer__title">
              <SelectIcon />
              {count} selected
            </span>
            <button
              type="button"
              className="vibe-edit-composer__close"
              aria-label="Clear selection"
              onClick={() => elements.forEach((el) => onDeselect(el.id))}
              disabled={applying}
            >
              ✕
            </button>
          </div>

          {phase === 'error' && (
            <div className="vibe-edit-composer__error" role="alert">
              That edit couldn’t be sent. Try again.
            </div>
          )}

          <div className="vibe-edit-composer__box">
            <div className="vibe-edit-composer__input-row">
              {elements.map((el) => (
                <span key={el.id} className="vibe-edit-composer__chip" title={el.label}>
                  <span className="vibe-edit-composer__chip-label">{el.label}</span>
                  <button
                    type="button"
                    className="vibe-edit-composer__chip-remove"
                    aria-label={`Remove ${el.label} from selection`}
                    onClick={() => onDeselect(el.id)}
                    disabled={applying}
                  >
                    ✕
                  </button>
                </span>
              ))}
              <textarea
                ref={textareaRef}
                className="vibe-edit-composer__textarea"
                rows={1}
                value={draft}
                placeholder="Describe your edits…"
                disabled={applying}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (phase === 'error') {
                    setPhase('idle');
                  }
                }}
                onKeyDown={onKeyDown}
              />
            </div>
            <div className="vibe-edit-composer__footer">
              <button
                type="button"
                className="vibe-edit-composer__send"
                disabled={!canSend}
                onClick={() => void send()}
                aria-label="Send to Agent"
              >
                <SendIcon />
                {applying ? 'Sending…' : 'Send to Agent'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
