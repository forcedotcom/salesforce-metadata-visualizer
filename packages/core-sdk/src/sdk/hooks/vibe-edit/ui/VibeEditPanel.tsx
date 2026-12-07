/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import React, { useEffect, useRef, useState } from 'react';
import './VibeEditPanel.css';
import { sdkT } from '../../../i18n/messages';

/** Paper-plane send glyph for the "Send to Agent" CTA (matches the design). */
function SendIcon(): React.ReactElement {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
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

/** A single selected element shown as a chip in the panel. */
export interface VibeEditChip {
  /** Text shown on the chip. */
  label: string;
  /** Tooltip / full identifier. */
  title?: string;
  /** Visual variant — 'primary' tints the chip with the accent (e.g. fields). */
  variant?: 'default' | 'primary';
}

interface VibeEditPanelProps {
  /** Chips describing the current selection. Empty ⇒ the panel is hidden. */
  chips: VibeEditChip[];
  /** Submit the prompt for the current selection. Returns whether dispatch succeeded. */
  onSubmit: (prompt: string) => boolean;
  /** Clear the current selection (also dismisses the panel). */
  onClear: () => void;
  /**
   * Remove a single selected element by its chip index — an explicit,
   * gesture-free deselect path (the chip's ✕). Optional; when omitted the chips
   * render without a remove button.
   */
  onRemove?: (index: number) => void;
  /** Optional placeholder for the prompt textarea. */
  placeholder?: string;
  /**
   * Reports whether the user has a non-empty draft while the panel is showing.
   * Only the boolean leaves the panel (never the text); used for abandon telemetry.
   */
  onDraftChange?: (hasText: boolean) => void;
}

/**
 * Bottom-docked prompt UI for the vibe-edit flow, shared across plugins. Appears
 * whenever one or more elements are selected. The user describes the change and
 * submits; the plugin maps the selection to context and hands it to the host's
 * coding agent. This component is plugin-agnostic — it only renders chips + a
 * textarea and reports the typed prompt back via onSubmit.
 */
export const VibeEditPanel: React.FC<VibeEditPanelProps> = ({
  chips,
  onSubmit,
  onClear,
  onRemove,
  placeholder,
  onDraftChange,
}) => {
  const [prompt, setPrompt] = useState('');
  const [sent, setSent] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const count = chips.length;
  const empty = count === 0;

  // Focus the textarea as soon as a selection brings the panel up.
  useEffect(() => {
    if (!empty) {
      textareaRef.current?.focus();
    }
  }, [empty]);

  // Tell the owner whether a draft is in progress (boolean only, never the text).
  const draftHasText = !empty && prompt.trim().length > 0;
  useEffect(() => {
    onDraftChange?.(draftHasText);
  }, [draftHasText, onDraftChange]);

  // Reset the transient "sent" status when the selection changes.
  const signature = chips.map((c) => c.title ?? c.label).join('|');
  useEffect(() => {
    setSent(false);
  }, [signature]);

  if (empty) {
    return null;
  }

  const canSubmit = prompt.trim().length > 0;

  const handleSubmit = () => {
    if (!canSubmit) {
      return;
    }
    const ok = onSubmit(prompt);
    if (ok) {
      setSent(true);
      setPrompt('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Cmd/Ctrl+Enter submits; plain Enter inserts a newline.
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="vibe-edit-panel" role="dialog" aria-label={sdkT('panel.dialog')}>
      <div className="vibe-edit-panel__header">
        <span className="vibe-edit-panel__title">{sdkT('panel.title', { count })}</span>
        <button
          className="vibe-edit-panel__close"
          onClick={onClear}
          aria-label={sdkT('panel.clear')}
          type="button"
        >
          ✕
        </button>
      </div>

      <div className="vibe-edit-panel__chips">
        {chips.map((chip, i) => (
          <span
            className={`vibe-edit-panel__chip ${
              chip.variant === 'primary' ? 'vibe-edit-panel__chip--field' : ''
            }`}
            key={`${chip.title ?? chip.label}:${i}`}
            title={chip.title ?? chip.label}
          >
            <span className="vibe-edit-panel__chip-label">{chip.label}</span>
            {onRemove && (
              <button
                type="button"
                className="vibe-edit-panel__chip-remove"
                aria-label={sdkT('panel.removeChip', { label: chip.label })}
                onClick={() => onRemove(i)}
              >
                ✕
              </button>
            )}
          </span>
        ))}
      </div>

      {/* The submit CTA lives INSIDE the input box (bottom-right), matching the
          design — the textarea reserves bottom padding so typed text never runs
          under the button. */}
      <div className="vibe-edit-panel__input-wrap">
        <textarea
          ref={textareaRef}
          className="vibe-edit-panel__input"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder ?? sdkT('panel.placeholder')}
          rows={3}
        />
        <button
          className="vibe-edit-panel__submit"
          onClick={handleSubmit}
          disabled={!canSubmit}
          type="button"
        >
          <SendIcon />
          <span>{sdkT('panel.send')}</span>
        </button>
      </div>

      <div className="vibe-edit-panel__footer">
        {/* Polite live region so assistive tech hears the dispatch confirmation. */}
        <span className="vibe-edit-panel__hint" role="status" aria-live="polite">
          {sent ? sdkT('panel.sent') : sdkT('panel.hint')}
        </span>
      </div>
    </div>
  );
};
