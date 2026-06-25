/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * useVibeEdit — the drop-in vibe-edit hook (plugin-side, core-sdk).
 *
 * Owns the generic ~90% of the vibe-edit plumbing so a consumer plugin supplies
 * only the irreducible semantic residue:
 *
 *   - tag its own DOM via getSelectableProps(type, id)  (only the plugin knows
 *     its element identity), and
 *   - a small mapper `spec.map(selected, data) => SpatialContext[]` that turns
 *     the raw selection into structured context (the genuinely plugin-specific
 *     step — see ARCHITECTURE.md §5).
 *
 * The hook internally owns: the useMarqueeSelection state machine, the
 * MarqueeSelection overlay (active when select-mode is on), the VibeEditPanel,
 * a select-mode toggle button, chip generation from the current selection, and
 * the handoff — building the EditRequest from spec.map(...) and calling
 * sendToHost({ type: SUBMIT_EDIT, payload }).
 *
 * Because plugins render their own React DOM inside an iframe the framework
 * cannot reach, a plugin-side hook is the only architecturally valid home for
 * this logic (ARCHITECTURE.md §3).
 */

import React, { useCallback, useMemo, useState } from 'react';
import { MarqueeSelection } from './selection/MarqueeSelection.js';
import { useMarqueeSelection } from './selection/useMarqueeSelection.js';
import { SELECTABLE_ATTR, TYPE_ATTR, ID_ATTR, type SelectedItem } from './selection/types.js';
import { VibeEditPanel, type VibeEditChip } from './vibeEdit/VibeEditPanel.js';
import { sendToHost } from '../utils/HostCommunicationUtils.js';
import { WebviewMessageType } from '../webviewMessageTypes.js';
import type { EditRequest, SpatialContext } from '../webviewMessageTypes.js';
import './useVibeEdit.css';

/**
 * The plugin-specific selection spec. PR 1/2 ship the code-mapper form only;
 * the declarative descriptor (ARCHITECTURE.md §6) is deferred.
 */
export interface VibeEditSpec<TData> {
  /**
   * Code escape-hatch — the form PR 1/2 implement. Maps the raw selection (in
   * selection/insertion order) plus the plugin's data into one SpatialContext
   * per selected element. This is where the plugin encodes element identity,
   * salient attributes, and the source file path (ARCHITECTURE.md §5).
   */
  map: (selected: SelectedItem[], data: TData) => SpatialContext[];
  /** DEFERRED (ARCHITECTURE.md §6): declarative descriptor; mutually exclusive with `map`. */
  // descriptor?: SelectionDescriptor;
}

/** The props the plugin spreads onto each selectable element to tag it. */
export interface SelectableProps {
  [SELECTABLE_ATTR]: string;
  [TYPE_ATTR]: string;
  [ID_ATTR]: string;
}

/** Optional ergonomics for the hook's built-in UI pieces. */
export interface UseVibeEditOptions {
  /** Placeholder for the VibeEditPanel prompt textarea. */
  placeholder?: string;
  /** Label shown on the toggle when select-mode is OFF. Default: 'Select'. */
  selectLabel?: string;
  /** Label shown on the toggle when select-mode is ON. Default: 'Selecting'. */
  selectingLabel?: string;
  /**
   * Builds a chip for a selected element. Defaults to label = apiName, title =
   * `${elementType}: ${apiName}`, variant = 'primary' for `field` elements.
   */
  chipFor?: (ctx: SpatialContext) => VibeEditChip;
}

export interface UseVibeEditResult {
  /** Select-mode toggle button — mount in the toolbar. */
  toggleButton: React.ReactNode;
  /** Marquee overlay — mount over the (positioned) canvas. */
  overlay: React.ReactNode;
  /** The prompt / chip / submit panel — mount once near the canvas. */
  panel: React.ReactNode;
  /** Whether select-mode is currently active. */
  selectMode: boolean;
  /** True if a given type::id is currently selected. */
  isSelected: (type: string, id: string) => boolean;
  /**
   * Tagging helper — spread onto a selectable element to make it hit-testable.
   * Returns empty when select-mode is OFF so tagging is inert during normal nav.
   */
  getSelectableProps: (type: string, id: string) => SelectableProps | Record<string, never>;
}

/** Default chip projection from a SpatialContext. */
function defaultChipFor(ctx: SpatialContext): VibeEditChip {
  return {
    label: ctx.apiName,
    title: `${ctx.elementType}: ${ctx.apiName}`,
    variant: ctx.elementType === 'field' ? 'primary' : 'default',
  };
}

/** SVG marquee glyph for the default toggle button. */
function ToggleIcon(): React.ReactElement {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect
        x="2"
        y="2"
        width="12"
        height="12"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="2.5 2"
      />
      <path
        d="M6.5 8.5l1.5 1.5 3-3.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * The vibe-edit hook. Mount the three returned nodes (toggleButton, overlay,
 * panel), tag selectable elements via getSelectableProps, and supply a mapper.
 */
export function useVibeEdit<TData>(args: {
  /** The plugin's parsed data, typically from getPluginData(). */
  data: TData;
  /** The plugin-specific selection spec (code mapper form). */
  spec: VibeEditSpec<TData>;
  /** Optional UI ergonomics. */
  options?: UseVibeEditOptions;
}): UseVibeEditResult {
  const { data, spec, options } = args;
  const { map } = spec;
  const placeholder = options?.placeholder;
  const selectLabel = options?.selectLabel ?? 'Select';
  const selectingLabel = options?.selectingLabel ?? 'Selecting';
  const chipFor = options?.chipFor ?? defaultChipFor;

  const [selectMode, setSelectMode] = useState(false);
  const marquee = useMarqueeSelection();

  // Map the raw selection → SpatialContext[] once; both chips and the handoff
  // derive from it so they never drift.
  const contexts = useMemo<SpatialContext[]>(
    () => map(marquee.items, data),
    [map, marquee.items, data]
  );

  const chips = useMemo<VibeEditChip[]>(() => contexts.map(chipFor), [contexts, chipFor]);

  const handleSubmit = useCallback(
    (prompt: string): boolean => {
      const request: EditRequest = {
        prompt: prompt.trim(),
        attachments: contexts,
      };
      return sendToHost({
        type: WebviewMessageType.SUBMIT_EDIT,
        payload: request,
      });
    },
    [contexts]
  );

  const handleToggleSelectMode = useCallback(() => {
    setSelectMode((prev) => {
      const next = !prev;
      // Leaving select-mode clears the selection (matches prior plugin behavior).
      if (!next) {
        marquee.clear();
      }
      return next;
    });
  }, [marquee]);

  const getSelectableProps = useCallback(
    (type: string, id: string): SelectableProps | Record<string, never> =>
      selectMode
        ? { [SELECTABLE_ATTR]: '', [TYPE_ATTR]: type, [ID_ATTR]: id }
        : {},
    [selectMode]
  );

  const toggleButton = (
    <button
      className={`mv-vibe-edit-toggle ${selectMode ? 'mv-vibe-edit-toggle--active' : ''}`}
      onClick={handleToggleSelectMode}
      aria-label="Select components to edit with AI"
      title="Select components to edit with AI"
      type="button"
    >
      <ToggleIcon />
      <span>{selectMode ? selectingLabel : selectLabel}</span>
    </button>
  );

  const overlay = (
    <MarqueeSelection
      active={selectMode}
      selected={marquee.selected}
      onReplace={marquee.replace}
      onAdd={marquee.add}
      onToggle={marquee.toggle}
      onClear={marquee.clear}
    />
  );

  const panel = (
    <VibeEditPanel
      chips={chips}
      onSubmit={handleSubmit}
      onClear={marquee.clear}
      placeholder={placeholder}
    />
  );

  return {
    toggleButton,
    overlay,
    panel,
    selectMode,
    isSelected: marquee.isSelected,
    getSelectableProps,
  };
}
