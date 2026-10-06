/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * ComposerEditPanel — the VS-Code-only vibe-edit composer, grafted from the
 * Storybook "Select-to-Edit / Option 2" popover (ComposerEditPopover.tsx) onto
 * the shipped useVibeEdit engine.
 *
 * The prototype drove the composer from a DesignModeProvider that owned its own
 * selection engine; this panel is instead a PURE, prop-fed view. The shipped
 * engine still owns marquee selection, SelectionGraph tagging, the SpatialContext
 * handoff, and the post-Send processing/confirmation state — this component only
 * renders the vibes ChatComposer (seeding one @mention chip per selected element)
 * and reports the typed prompt + chosen chat routing back via `onSend`.
 *
 * It is the default export so the engine can `React.lazy(() => import(...))` it
 * behind isVsCodeHost(): the vendored vibes-ui fork + lucide-react +
 * tailwind-merge land in a separate async chunk that only the VS Code host ever
 * fetches, so the classic web / Builder Central bundles stay lean.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  MessageSquare,
  MessageSquarePlus,
  SendHorizontal,
  X,
  Check,
} from 'lucide-react';
import type { ChatTarget } from '../../../../webviewMessageTypes.js';
import { ChatComposer } from './vendor/vibes-ui/chat/ChatComposer';
import { CURSOR_ICON, ProcessingPulseOverlay } from './designModeBridge.js';
import './vendor/vibes-ui/vibes-ui-tokens.css';
import './vibes-theme-bridge.css';

/** One selected visualization element, projected by the engine for the composer. */
export interface ComposerElement {
  /** Stable id (the element's `data-mv-id` / SpatialContext identity). */
  id: string;
  /** Human label shown on the seeded @mention chip. */
  label: string;
}

export interface ComposerEditPanelProps {
  /** The current selection, one entry per element. Empty ⇒ the composer card is hidden. */
  selected: ComposerElement[];
  /**
   * Submit the typed prompt for the current selection with the chosen chat
   * routing. Returns whether the handoff dispatched (the engine sends
   * SUBMIT_EDIT + starts the processing pulse). A falsy return leaves the
   * composer intact so the user can retry.
   */
  onSend: (prompt: string, chatTarget: ChatTarget) => boolean;
  /** Clear the current selection (dismisses the composer). */
  onExit: () => void;
  /** Placeholder for the composer input. */
  placeholder?: string;
  /** Snapshot registry (id -> live DOM node) for the processing overlay, engine-owned. */
  pulseRegistry: Map<string, HTMLElement>;
  /** Ids currently shimmering (agent working). */
  processingIds: string[];
  /** Ids currently confirmed ("Edit successful"). */
  successIds: string[];
  /** Dismiss the success confirmation. */
  clearSuccess: () => void;
}

const POPOVER_WIDTH = 520;

type MentionSignal = { seq: number; id: string; type: string; label: string };

function RoutingItem({
  active,
  onClick,
  label,
  hint,
  icon,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  hint?: string;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={active}
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 8,
        padding: '6px 8px',
        borderRadius: 6,
        border: 'none',
        background: active ? 'var(--color-surface-hover)' : 'transparent',
        color: 'var(--color-text-primary)',
        cursor: 'pointer',
        textAlign: 'left',
        width: '100%',
      }}
      onMouseEnter={(e) => {
        if (!active) {
          e.currentTarget.style.background = 'var(--color-surface-hover)';
        }
      }}
      onMouseLeave={(e) => {
        if (!active) {
          e.currentTarget.style.background = 'transparent';
        }
      }}
    >
      <span
        style={{
          width: 14,
          display: 'inline-flex',
          justifyContent: 'center',
          paddingTop: 1,
          color: 'var(--color-interactive)',
        }}
      >
        {active ? <Check size={12} /> : (icon ?? null)}
      </span>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
        <span style={{ fontSize: 13, fontWeight: 500 }}>{label}</span>
        {hint ? (
          <span style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>{hint}</span>
        ) : null}
      </span>
    </button>
  );
}

/**
 * "Select to edit" header bar above the nested composer card: the edit intent on
 * the left, an × to exit on the right.
 */
function ReviewHeader({ onExit, count }: { onExit: () => void; count: number }) {
  return (
    <div
      className="select-to-edit-review-header"
      style={{
        padding: '2px 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        color: 'var(--color-text-secondary)',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        <span style={{ display: 'inline-flex', flexShrink: 0 }}>{CURSOR_ICON}</span>
        <span style={{ fontSize: 13, fontWeight: 500 }}>{count} selected</span>
      </span>
      <button
        type="button"
        onClick={onExit}
        aria-label="Exit select to edit"
        data-tooltip="Exit"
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
          color: 'var(--color-text-secondary)',
          cursor: 'pointer',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'var(--color-surface-hover)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'transparent';
        }}
      >
        <X size={16} />
      </button>
    </div>
  );
}

/**
 * Split send button — the wide body sends to the currently-chosen destination
 * (its label names it), the divided caret opens a small menu to switch the
 * destination. Picking a destination only changes the selection (and the label)
 * — it never sends. Kept from the prototype's "composer-split" mode: the VS Code
 * composer always exposes new-vs-current chat routing.
 */
function SplitSendButton({
  send,
  disabled,
  chatTarget,
  setChatTarget,
}: {
  send: () => void;
  disabled: boolean;
  chatTarget: ChatTarget;
  setChatTarget: (t: ChatTarget) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handler = (event: MouseEvent) => {
      if (rootRef.current?.contains(event.target as Node)) {
        return;
      }
      setOpen(false);
    };
    document.addEventListener('mousedown', handler, true);
    return () => document.removeEventListener('mousedown', handler, true);
  }, [open]);

  const isNew = chatTarget.kind === 'new';
  const label = isNew ? 'Send to new chat' : 'Send to current chat';

  const zoneBase: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: 36,
    border: 'none',
    background: disabled
      ? 'color-mix(in srgb, var(--color-primary-action) 55%, transparent)'
      : 'var(--color-primary-action)',
    color: 'var(--color-primary-action-foreground)',
    cursor: disabled ? 'default' : 'pointer',
    fontFamily: 'inherit',
    fontSize: 13,
    fontWeight: 500,
  };

  return (
    <div ref={rootRef} style={{ position: 'relative', display: 'inline-flex' }}>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'stretch',
          borderRadius: 8,
          overflow: 'hidden',
        }}
      >
        <button
          type="button"
          onClick={send}
          disabled={disabled}
          aria-label={label}
          data-tooltip={label}
          data-tooltip-align="end"
          style={{ ...zoneBase, gap: 6, padding: '0 12px' }}
        >
          <SendHorizontal size={14} style={{ flexShrink: 0 }} />
          <span>{label}</span>
        </button>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label="Change destination"
          data-tooltip="Change destination"
          data-tooltip-align="end"
          style={{
            ...zoneBase,
            width: 30,
            cursor: 'pointer',
            borderLeft:
              '1px solid color-mix(in srgb, var(--color-primary-action-foreground) 28%, transparent)',
          }}
        >
          <ChevronDown
            size={14}
            style={{
              transition: 'transform 120ms ease',
              transform: open ? 'rotate(180deg)' : 'none',
            }}
          />
        </button>
      </div>

      {open ? (
        <div
          role="menu"
          style={{
            position: 'absolute',
            bottom: 'calc(100% + 8px)',
            right: 0,
            zIndex: 60,
            minWidth: 240,
            padding: 4,
            borderRadius: 10,
            border: '1px solid var(--color-border-default)',
            background: 'var(--color-surface-elevated)',
            boxShadow: 'var(--shadow-lg)',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <RoutingItem
            active={isNew}
            onClick={() => {
              setChatTarget({ kind: 'new' });
              setOpen(false);
            }}
            icon={<MessageSquarePlus size={13} />}
            label="New chat"
            hint="Keep the current conversation clean"
          />
          <RoutingItem
            active={!isNew}
            onClick={() => {
              setChatTarget({ kind: 'existing', id: 'existing', label: 'Current chat' });
              setOpen(false);
            }}
            icon={<MessageSquare size={13} />}
            label="Current chat"
            hint="Continue in the current conversation"
          />
        </div>
      ) : null}
    </div>
  );
}

/**
 * The composer panel. Fixed, bottom-docked (the shipped VibeEditPanel's seam —
 * this is a drop-in replacement for it in the VS Code host), holding a
 * ReviewHeader above the vibes ChatComposer with each selected element seeded as
 * an inline @mention chip. The ProcessingPulseOverlay is mounted here too so the
 * entire composer feature — vendored fork included — stays inside the one lazy
 * chunk.
 */
export default function ComposerEditPanel({
  selected,
  onSend,
  onExit,
  placeholder,
  pulseRegistry,
  processingIds,
  successIds,
  clearSuccess,
}: ComposerEditPanelProps) {
  const [chatTarget, setChatTarget] = useState<ChatTarget>({ kind: 'new' });
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Drive inline mention-chip insertion. The composer inserts one chip per
  // `mentionSignal` seq-advance on a rAF, so chips must be seeded one at a time.
  const [mentionSignal, setMentionSignal] = useState<MentionSignal | null>(null);
  const seqRef = useRef(0);
  const seededRef = useRef<Set<string>>(new Set());
  const pendingRef = useRef<ComposerElement[]>([]);
  const pumpingRef = useRef(false);

  const pump = useCallback(() => {
    if (pumpingRef.current) {
      return;
    }
    const next = pendingRef.current.shift();
    if (!next) {
      return;
    }
    pumpingRef.current = true;
    seqRef.current += 1;
    setMentionSignal({ seq: seqRef.current, id: next.id, type: 'symbol', label: next.label });
    // Wait two frames — one for the composer to consume the signal, one for its
    // own rAF insertion to land — before seeding the next chip.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        pumpingRef.current = false;
        pump();
      })
    );
  }, []);

  useEffect(() => {
    // Selection cleared → reset so the next open reseeds from scratch.
    if (selected.length === 0) {
      seededRef.current.clear();
      pendingRef.current = [];
      return;
    }
    const fresh = selected.filter((e) => !seededRef.current.has(e.id));
    if (fresh.length === 0) {
      return;
    }
    fresh.forEach((e) => seededRef.current.add(e.id));
    pendingRef.current.push(...fresh);
    pump();
  }, [selected, pump]);

  // The vibes placeholder only paints when the field is fully empty
  // (:empty::before), but we always seed the selection as inline chips, so it
  // never shows. Flag the editable as `data-untyped` whenever it holds no prose
  // beyond the chips + zero-width spacers; a scoped ::after rule then paints the
  // placeholder as ghost text right after the chips, and clears once you type.
  useEffect(() => {
    const editable = containerRef.current?.querySelector<HTMLElement>('.composer-editable');
    if (!editable) {
      return;
    }
    const recompute = () => {
      let prose = '';
      editable.childNodes.forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          prose += node.textContent ?? '';
        } else if (node instanceof HTMLElement && !node.classList.contains('mention-token')) {
          prose += node.textContent ?? '';
        }
      });
      const stripped = prose.replace(new RegExp('[\\u200B\\s]', 'g'), '');
      editable.toggleAttribute('data-untyped', stripped.length === 0);
    };
    recompute();
    editable.addEventListener('input', recompute);
    return () => editable.removeEventListener('input', recompute);
  }, [selected]);

  const handleSend = useCallback(
    (message: string) => {
      if (!message.trim()) {
        return;
      }
      const ok = onSend(message.trim(), chatTarget);
      if (ok) {
        seededRef.current.clear();
        pendingRef.current = [];
      }
    },
    [onSend, chatTarget]
  );

  return (
    <>
      {selected.length > 0 ? (
        <div
          ref={containerRef}
          className="vibes-scope"
          style={{
            position: 'fixed',
            bottom: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            width: POPOVER_WIDTH,
            zIndex: 1000,
          }}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              padding: '8px 0 0',
              borderRadius: 12,
              border: '1px solid var(--color-border-default)',
              background: 'var(--color-surface-canvas)',
              boxShadow: 'var(--shadow-xl)',
            }}
          >
            <ReviewHeader onExit={onExit} count={selected.length} />
            <ChatComposer
              onSend={handleSend}
              mentionSignal={mentionSignal}
              isActive
              placeholder={placeholder ?? 'Describe your edits…'}
              sendControl={({ send, disabled }) => (
                <SplitSendButton
                  send={send}
                  disabled={disabled}
                  chatTarget={chatTarget}
                  setChatTarget={setChatTarget}
                />
              )}
              showModelSelector={false}
              showPlanButton={false}
              showAttachButton={false}
            />
          </div>
        </div>
      ) : null}
      <ProcessingPulseOverlay
        registry={pulseRegistry}
        processingIds={processingIds}
        successIds={successIds}
        clearSuccess={clearSuccess}
      />
    </>
  );
}
