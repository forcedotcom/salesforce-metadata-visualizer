/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * useVibeEdit — the drop-in vibe-edit hook (plugin-side, core-sdk).
 *
 * SelectionGraph (C1 + C4) — the single, final selection path. The plugin's
 * parser emits a normalized `SelectableNode[]` (via IMetadataParser.getSelectableNodes),
 * and each node is rendered with `data-mv-id={node.id}`. Given those nodes the
 * hook does EVERYTHING generically:
 *
 *   - stamps the hit-test contract (data-mv-selectable / -type) onto the tagged
 *     elements, kept live across re-renders via a MutationObserver, and
 *   - builds SpatialContext by a pure `Map.get(id)` over the nodes — no
 *     per-plugin buildContext, no descriptors, no shape traversal.
 *
 * The plugin's only residue is the parser's one-time node projection plus the
 * `data-mv-id` render — there is no plugin-side selection logic.
 *
 * The hook internally owns: the useMarqueeSelection state machine, the
 * MarqueeSelection overlay (active when select-mode is on), the VibeEditPanel,
 * a select-mode toggle button, chip generation from the current selection, and
 * the handoff — building the EditRequest and calling
 * sendToHost({ type: SUBMIT_EDIT, payload }).
 *
 * Because plugins render their own React DOM inside an iframe the framework
 * cannot reach, a plugin-side hook is the only architecturally valid home for
 * this logic (ARCHITECTURE.md §3).
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MarqueeSelection } from './MarqueeSelection.js';
import { useMarqueeSelection } from '../selection/useMarqueeSelection.js';
import { ID_ATTR, TYPE_ATTR, SELECTED_ATTR, HOVER_ATTR, type SelectedItem } from '../selection/types.js';
import type { SelectableNode } from '../selection/selectionGraph.js';
import {
  tagSelectionGraphLive,
  buildContextsFromNodes,
} from '../selection/selectionGraphEngine.js';
import { VibeEditPanel, type VibeEditChip } from './VibeEditPanel.js';
import { sendToHost } from '../../../utils/HostCommunicationUtils.js';
import { WebviewMessageType } from '../../../webviewMessageTypes.js';
import type { EditRequest, SpatialContext } from '../../../webviewMessageTypes.js';
import './useVibeEdit.css';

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
  /**
   * Called when the user double-clicks a selectable element while in select-mode.
   * Lets the plugin drill into a nested view (e.g. open a subagent's detail) WITHOUT
   * leaving select-mode. Receives the node id (data-mv-id) of the activated element.
   */
  onActivate?: (nodeId: string) => void;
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
}

/**
 * Vibe-edit availability predicate — the feature-gate contract.
 *
 * The host (VS Code engine / framework web path) forwards `SelectableNode[]`
 * ONLY when vibe-edit is wired end-to-end AND enabled: it withholds them when
 * the feature is gated off (e.g. App Studio's SPA drops `selectableNodes` when
 * the `vibeEdit` gate is closed). So the presence of nodes IS the on-signal and
 * their absence is graceful degradation — no separate flag rides the wire.
 *
 * Pure so it can be unit-tested in core-sdk's node-env jest project (no DOM /
 * testing-library); the hook branches on it to render no selection UI when off.
 */
export function isVibeEditAvailable(nodes: SelectableNode[]): boolean {
  return nodes.length > 0;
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
 * panel) and render `data-mv-id={node.id}` on each selectable element; pass the
 * same `nodes` the parser emitted.
 */
export function useVibeEdit(args: {
  /** The normalized node list emitted by the plugin's parser (SelectionGraph). */
  nodes: SelectableNode[];
  /** Optional UI ergonomics. */
  options?: UseVibeEditOptions;
}): UseVibeEditResult {
  const { nodes, options } = args;
  const placeholder = options?.placeholder;
  const selectLabel = options?.selectLabel ?? 'Select';
  const selectingLabel = options?.selectingLabel ?? 'Selecting';
  const chipFor = options?.chipFor ?? defaultChipFor;
  const onActivate = options?.onActivate;

  const [selectMode, setSelectMode] = useState(false);
  const [hovered, setHovered] = useState<SelectedItem | null>(null);
  const marquee = useMarqueeSelection();

  // The plugin rendered data-mv-id={node.id}; the engine stamps the hit-test
  // contract (data-mv-selectable / -type) onto those elements and keeps it live
  // across re-renders via a MutationObserver (childList + subtree only).
  const graphTagRef = useRef<Map<string, HTMLElement>>(new Map());
  useEffect(() => {
    if (!selectMode) {
      return;
    }
    return tagSelectionGraphLive(nodes, graphTagRef.current);
  }, [selectMode, nodes]);

  // Reflect the current selection onto the DOM as `data-mv-selected` so the
  // plugin's CSS can render a visible selected state (issue: selection was
  // invisible, so click-to-deselect had no feedback). Keyed off the selection
  // map + selectMode; when select-mode turns off, all marks are removed. Uses
  // data-mv-id to find the elements — the same ids the marquee selection holds.
  useEffect(() => {
    if (typeof document === 'undefined') {
      return undefined;
    }
    const marked: HTMLElement[] = [];
    if (selectMode) {
      const els = document.querySelectorAll(`[${ID_ATTR}]`);
      for (let i = 0; i < els.length; i++) {
        const el = els.item(i) as HTMLElement;
        const id = el.getAttribute(ID_ATTR) ?? '';
        const type = el.getAttribute(TYPE_ATTR) ?? '';
        // Selection is keyed by `type::id`; an element only counts as selected
        // when both match (guards against id collisions across node types).
        if (id && marquee.isSelected(type, id)) {
          el.setAttribute(SELECTED_ATTR, '');
          marked.push(el);
        }
      }
    }
    return () => {
      for (const el of marked) {
        el.removeAttribute(SELECTED_ATTR);
      }
    };
  }, [selectMode, marquee.selected, nodes]);

  // Reflect the hovered element onto the DOM as `data-mv-hover` so the plugin's
  // CSS renders a hover outline (mirrors the data-mv-selected effect above).
  // Marks the single [data-mv-id] element whose id AND type match the hovered
  // item; cleared when hover leaves or select-mode turns off.
  useEffect(() => {
    if (typeof document === 'undefined' || !selectMode || !hovered) {
      return undefined;
    }
    const els = document.querySelectorAll(`[${ID_ATTR}]`);
    let marked: HTMLElement | null = null;
    for (let i = 0; i < els.length; i++) {
      const el = els.item(i) as HTMLElement;
      const id = el.getAttribute(ID_ATTR) ?? '';
      const type = el.getAttribute(TYPE_ATTR) ?? '';
      if (id === hovered.id && type === hovered.type) {
        el.setAttribute(HOVER_ATTR, '');
        marked = el;
        break;
      }
    }
    return () => {
      marked?.removeAttribute(HOVER_ATTR);
    };
  }, [selectMode, hovered, nodes]);

  // Map the raw selection → SpatialContext[] once by a pure Map.get(id) over the
  // nodes; both chips and the handoff derive from it so they never drift.
  const contexts = useMemo<SpatialContext[]>(
    () => buildContextsFromNodes(marquee.items, nodes),
    [nodes, marquee.items]
  );

  const chips = useMemo<VibeEditChip[]>(() => contexts.map(chipFor), [contexts, chipFor]);

  const handleSubmit = useCallback(
    (prompt: string): boolean => {
      const request: EditRequest = {
        prompt: prompt.trim(),
        attachments: contexts,
      };
      const sent = sendToHost({
        type: WebviewMessageType.SUBMIT_EDIT,
        payload: request,
      });
      // Reset locally as soon as the request is handed off — the user gets
      // immediate feedback (overlay + panel disappear, selection cleared) rather
      // than waiting on the host's async edit to complete. Only reset on a
      // successful send so a failed handoff leaves the selection intact to retry.
      if (sent) {
        marquee.clear();
        setSelectMode(false);
      }
      return sent;
    },
    [contexts, marquee]
  );

  // Explicit, gesture-free deselect: remove one selected element by its chip
  // index. chips/contexts are derived from marquee.items in order, so the chip
  // index maps directly to marquee.items[index]. toggle() removes it (it's
  // already selected). This is the reliable deselect path — canvas click-timing
  // competes with double-click-to-drill-in, so the chip ✕ is authoritative.
  const handleRemove = useCallback(
    (index: number) => {
      const item = marquee.items[index];
      if (item) {
        marquee.toggle(item);
      }
    },
    [marquee]
  );

  const handleToggleSelectMode = useCallback(() => {
    setSelectMode((prev) => {
      const next = !prev;
      // Leaving select-mode clears the selection (matches prior plugin behavior)
      // and drops any lingering hover so its outline doesn't persist.
      if (!next) {
        marquee.clear();
        setHovered(null);
      }
      return next;
    });
  }, [marquee]);

  // Graceful degradation: when the host forwarded no selectable nodes, vibe-edit
  // is gated off (or unsupported) for this host/file — render NOTHING (no toggle,
  // overlay, or panel) so the visualization is a plain diagram. Placed after all
  // hook calls above to keep hook order stable across renders (rules of hooks);
  // only the returned UI is withheld.
  if (!isVibeEditAvailable(nodes)) {
    return {
      toggleButton: null,
      overlay: null,
      panel: null,
      selectMode: false,
      isSelected: () => false,
    };
  }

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
      onActivate={onActivate ? (item) => onActivate(item.id) : undefined}
      onHover={setHovered}
    />
  );

  const panel = (
    <VibeEditPanel
      chips={chips}
      onSubmit={handleSubmit}
      onClear={marquee.clear}
      onRemove={handleRemove}
      placeholder={placeholder}
    />
  );

  return {
    toggleButton,
    overlay,
    panel,
    selectMode,
    isSelected: marquee.isSelected,
  };
}
