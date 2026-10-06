/**
 * Copyright (c) 2026, Salesforce, Inc.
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
import { createPortal } from 'react-dom';
import { MarqueeSelection } from './MarqueeSelection.js';
import { useMarqueeSelection } from '../selection/useMarqueeSelection.js';
import { TYPE_ATTR, SELECTED_ATTR, HOVER_ATTR, type SelectedItem } from '../selection/types.js';
import type { SelectableNode } from '../selection/selectionGraph.js';
import {
  tagSelectionGraphLive,
  buildContextsFromNodes,
} from '../selection/selectionGraphEngine.js';
import { VibeEditPanel, type VibeEditChip } from './VibeEditPanel.js';
import { sendToHost, isVsCodeHost } from '../../../utils/HostCommunicationUtils.js';
import { WebviewMessageType } from '../../../webviewMessageTypes.js';
import type { ChatTarget, EditRequest, SpatialContext } from '../../../webviewMessageTypes.js';
import type { ComposerElement } from './composer/ComposerEditPanel.js';
import './useVibeEdit.css';

/**
 * The VS-Code-only composer panel, lazily imported so the vendored vibes-ui fork
 * (plus lucide-react / tailwind-merge) lands in a separate async chunk that only
 * the VS Code host ever fetches. The classic web / Builder Central path renders
 * VibeEditPanel and never loads this chunk — see the `panel` branch below and
 * isVsCodeHost(). Declared at module scope so its lazy identity is stable across
 * renders.
 */
const ComposerEditPanel = React.lazy(() => import('./composer/ComposerEditPanel.js'));

/**
 * DOM id of the host-chrome header-actions slot the VS Code extension renders
 * (see HeaderBarTemplate in visualizer-vscode-ext). The extension wraps the
 * plugin's HTML with the header in the SAME document (there is no iframe), so
 * the plugin can portal its select-mode toggle into this slot to place it in
 * the visualization's top header bar next to the filename — matching the
 * design. The literal MUST stay in sync with the id emitted by
 * HeaderBarTemplate. Absent on non-VS-Code hosts (the toggle stays inline).
 */
const HEADER_ACTIONS_SLOT_ID = 'viz-header-actions';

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
  /**
   * VS Code host only. When false (default), the select-mode toggle is portaled
   * into the extension's header-bar slot (#viz-header-actions) so it renders in
   * the visualization's top header next to the filename, matching the design.
   * Set true to keep the toggle inline where the plugin mounts it — used by
   * nested overlays (e.g. the agent subagent-detail panel) that have their own
   * inline header and must NOT collide in the single shared header slot. No
   * effect on non-VS-Code hosts, which always render the toggle inline.
   */
  toggleInline?: boolean;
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
   * Imperatively toggle a node's membership in the current selection by its
   * `type` + `id` (the same `data-mv-type` / `data-mv-id` the node renders).
   *
   * The marquee overlay only covers the positioned canvas, so selectable
   * elements rendered OUTSIDE it (e.g. the flow inspector sidebar's
   * detail rows, a sibling flex column) can never be reached by a click/drag
   * hit-test. Those elements are still tagged (the engine's tagger scans the
   * whole document) and still get the `[data-mv-selected]` CSS, but they need
   * this explicit write path to actually join the one unified selection set —
   * so a single SUBMIT_EDIT carries canvas + sidebar picks together. A no-op
   * when select-mode is off.
   */
  toggle: (type: string, id: string) => void;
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

/**
 * Toggle glyph: a pointer/cursor arrow sitting inside a dashed marquee box —
 * "select (drag a box) to edit". Matches the design's Select-to-Edit icon
 * (cursor + marquee), replacing the earlier dashed-box-with-checkmark.
 */
function ToggleIcon(): React.ReactElement {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      {/* dashed marquee box — square corners (no rx) per design: the dashes
          stay, the rounded corners do not. */}
      <rect
        x="1.5"
        y="1.5"
        width="9"
        height="9"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeDasharray="2 1.75"
      />
      {/* cursor / pointer arrow, tip near the box's lower-right */}
      <path
        d="M7 7l7 2.6-2.9 0.9-0.9 2.9L7 7z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="0.5"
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
  /**
   * File-level name of the current metadata file (from the plugin data
   * context's `fileName`). Stamped onto every SpatialContext as the fallback so
   * the always-available `fileName` contract holds even for nodes that carry no
   * per-node `filePath` (e.g. flexipage region/component nodes). Optional; when
   * omitted, only nodes with their own `filePath` surface a fileName.
   */
  fileName?: string;
  /** Optional UI ergonomics. */
  options?: UseVibeEditOptions;
}): UseVibeEditResult {
  const { nodes, fileName, options } = args;
  const placeholder = options?.placeholder;
  const selectLabel = options?.selectLabel ?? 'Select';
  const selectingLabel = options?.selectingLabel ?? 'Selecting';
  const chipFor = options?.chipFor ?? defaultChipFor;
  const onActivate = options?.onActivate;
  const toggleInline = options?.toggleInline ?? false;

  // VS Code host chrome renders a header-actions slot (#viz-header-actions) into
  // the SAME document as the plugin (the extension wraps the plugin HTML with
  // HeaderBarTemplate — no iframe). When present and header placement is enabled,
  // the select-mode toggle is portaled there so it sits in the top header bar.
  // Resolved lazily on mount — the slot exists in the painted HTML before plugin
  // JS runs — with an effect fallback to survive any remount ordering. Null on
  // non-VS-Code hosts and when `toggleInline` is set, so the toggle renders inline.
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(() =>
    !toggleInline && isVsCodeHost() && typeof document !== 'undefined'
      ? document.getElementById(HEADER_ACTIONS_SLOT_ID)
      : null
  );
  useEffect(() => {
    if (toggleInline || headerSlot || !isVsCodeHost() || typeof document === 'undefined') {
      return;
    }
    setHeaderSlot(document.getElementById(HEADER_ACTIONS_SLOT_ID));
  }, [toggleInline, headerSlot]);

  const [selectMode, setSelectMode] = useState(false);
  const [hovered, setHovered] = useState<SelectedItem | null>(null);
  // Elements the in-progress marquee currently covers (bulk-selection preview).
  // Keyed by `type::id`; reflected onto the DOM as the dotted hover mark so the
  // user sees what WILL be selected while still dragging. Empty when not dragging.
  const [previewed, setPreviewed] = useState<SelectedItem[]>([]);
  const marquee = useMarqueeSelection();

  // Post-Send processing/confirmation state for the VS Code composer's
  // ProcessingPulseOverlay (no-op on the classic web path, which never mounts
  // it). `pulseRegistry` is a snapshot of the submitted elements' live DOM nodes
  // captured at Send time — the overlay re-measures them every frame, and the
  // snapshot outlives the selection clear that tears down the engine's live tag
  // map (see handleSubmitTargeted).
  const [processingIds, setProcessingIds] = useState<string[]>([]);
  const [successIds, setSuccessIds] = useState<string[]>([]);
  const pulseRegistry = useRef<Map<string, HTMLElement>>(new Map());
  const pulseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      // Iterate the tagged-element map the engine already maintains
      // (id -> element, kept live by the MutationObserver) rather than
      // re-scanning the whole document on every selection change — this effect
      // fires per pointer event during a drag, so a full querySelectorAll here
      // is O(DOM) per mousemove.
      for (const [id, el] of graphTagRef.current) {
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

  // Reflect the hover affordance onto the DOM as `data-mv-hover` (the dotted
  // outline) so the plugin's CSS renders it. Marks the union of:
  //   - the single element under the pointer (`hovered`), and
  //   - every element the in-progress marquee covers (`previewed`) — the
  //     bulk-selection preview, so the user sees what WILL be selected mid-drag.
  // Keyed by `type::id`; all marks cleared when the set changes, hover leaves,
  // or select-mode turns off. (Single hover and drag preview are mutually
  // exclusive in practice — hover is suppressed during a drag — but marking the
  // union keeps this one effect the sole owner of the hover attribute.)
  useEffect(() => {
    if (typeof document === 'undefined' || !selectMode) {
      return undefined;
    }
    const wanted = new Set<string>();
    if (hovered) {
      wanted.add(`${hovered.type}::${hovered.id}`);
    }
    for (const p of previewed) {
      wanted.add(`${p.type}::${p.id}`);
    }
    if (wanted.size === 0) {
      return undefined;
    }
    // Same optimization as the selection effect: walk the engine's tagged map
    // (id -> element) instead of re-querying the document. This effect fires on
    // every hover/preview change — i.e. per mousemove during a marquee drag.
    const marked: HTMLElement[] = [];
    for (const [id, el] of graphTagRef.current) {
      const type = el.getAttribute(TYPE_ATTR) ?? '';
      if (id && wanted.has(`${type}::${id}`)) {
        el.setAttribute(HOVER_ATTR, '');
        marked.push(el);
      }
    }
    return () => {
      for (const el of marked) {
        el.removeAttribute(HOVER_ATTR);
      }
    };
  }, [selectMode, hovered, previewed, nodes]);

  // Map the raw selection → SpatialContext[] once by a pure Map.get(id) over the
  // nodes; both chips and the handoff derive from it so they never drift.
  const contexts = useMemo<SpatialContext[]>(
    () => buildContextsFromNodes(marquee.items, nodes, fileName),
    [nodes, marquee.items, fileName]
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

  // Dismiss the composer's "Edit successful" confirmation (outside click / after
  // rating). Stable so ProcessingPulseOverlay's effects don't re-run.
  const clearSuccess = useCallback(() => {
    setSuccessIds([]);
  }, []);

  // Play the shimmer on the just-submitted elements, then flip to the success
  // confirmation. Mirrors the prototype's timing (shimmer holds ~3.6s — the
  // stand-in for the agent's working duration — then the pill shows until the
  // user rates it or clicks away). VS-Code-only in effect: the overlay that
  // reads this state is mounted only by the composer panel.
  const startProcessingPulse = useCallback((ids: string[]) => {
    if (ids.length === 0) {
      return;
    }
    if (pulseTimeoutRef.current) {
      clearTimeout(pulseTimeoutRef.current);
    }
    setSuccessIds([]);
    setProcessingIds(ids);
    pulseTimeoutRef.current = setTimeout(() => {
      setProcessingIds([]);
      setSuccessIds(ids);
      pulseTimeoutRef.current = null;
    }, 3600);
  }, []);

  // Clear the pending shimmer→success timer if the hook unmounts mid-pulse.
  useEffect(
    () => () => {
      if (pulseTimeoutRef.current) {
        clearTimeout(pulseTimeoutRef.current);
      }
    },
    []
  );

  // Composer variant of the handoff: same SUBMIT_EDIT emit as handleSubmit, but
  // carries the composer's `chatTarget` routing and starts the processing pulse.
  // Snapshots the selected elements' live DOM nodes BEFORE clearing the selection
  // (which tears down the engine's live tag map) so the overlay can keep
  // re-measuring them as the canvas pans/zooms.
  const handleSubmitTargeted = useCallback(
    (prompt: string, chatTarget: ChatTarget): boolean => {
      const request: EditRequest = {
        prompt: prompt.trim(),
        attachments: contexts,
        chatTarget,
      };
      const ids = marquee.items.map((it) => it.id);
      pulseRegistry.current.clear();
      for (const { id } of marquee.items) {
        const el = graphTagRef.current.get(id);
        if (el) {
          pulseRegistry.current.set(id, el);
        }
      }
      const sent = sendToHost({
        type: WebviewMessageType.SUBMIT_EDIT,
        payload: request,
      });
      if (sent) {
        startProcessingPulse(ids);
        marquee.clear();
        setSelectMode(false);
      }
      return sent;
    },
    [contexts, marquee, startProcessingPulse]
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

  // Imperative select/deselect for selectable elements that live OUTSIDE the
  // marquee overlay's reach (e.g. the flow inspector sidebar's detail rows).
  // Routes through the same `marquee.toggle` the overlay's click gesture uses,
  // so canvas and off-canvas picks share one selection set and one handoff.
  // Gated on select-mode so a stray sidebar click while NOT selecting can't
  // silently build a hidden selection.
  const toggle = useCallback(
    (type: string, id: string) => {
      if (!selectMode) {
        return;
      }
      marquee.toggle({ type, id });
    },
    [selectMode, marquee]
  );

  const handleToggleSelectMode = useCallback(() => {
    setSelectMode((prev) => {
      const next = !prev;
      // Leaving select-mode clears the selection (matches prior plugin behavior)
      // and drops any lingering hover / marquee preview so no outline persists.
      if (!next) {
        marquee.clear();
        setHovered(null);
        setPreviewed([]);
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
      toggle: () => {},
    };
  }

  const toggleButtonEl = (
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

  // In the VS Code host, portal the toggle into the header-bar slot so it renders
  // next to the filename (design placement). Where no slot is resolved (web hosts,
  // or `toggleInline`), it renders inline wherever the plugin mounts `toggleButton`.
  const toggleButton = headerSlot ? createPortal(toggleButtonEl, headerSlot) : toggleButtonEl;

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
      onMarqueePreview={setPreviewed}
    />
  );

  // VS Code renders the new vibes composer (lazily loaded so its vendored fork
  // stays out of the web bundles); every other host keeps the classic panel
  // unchanged, which emits no chatTarget (the host then reuses the session
  // conversation). Chips/contexts are the single selection source both consume,
  // so the two panels never drift.
  let panel: React.ReactNode;
  if (isVsCodeHost()) {
    // Composer chips: one entry per attachment actually sent, so the seeded
    // @mentions match the SpatialContext handoff. The id is a stable per-element
    // key for mention de-dup only (cosmetic — never sent on the wire).
    const selected: ComposerElement[] = contexts.map((ctx, i) => ({
      id: `${ctx.elementType}:${ctx.apiName}:${i}`,
      label: chips[i]?.label ?? ctx.apiName,
    }));
    panel = (
      <React.Suspense fallback={null}>
        <ComposerEditPanel
          selected={selected}
          onSend={handleSubmitTargeted}
          onExit={marquee.clear}
          placeholder={placeholder}
          pulseRegistry={pulseRegistry.current}
          processingIds={processingIds}
          successIds={successIds}
          clearSuccess={clearSuccess}
        />
      </React.Suspense>
    );
  } else {
    panel = (
      <VibeEditPanel
        chips={chips}
        onSubmit={handleSubmit}
        onClear={marquee.clear}
        onRemove={handleRemove}
        placeholder={placeholder}
      />
    );
  }

  return {
    toggleButton,
    overlay,
    panel,
    selectMode,
    isSelected: marquee.isSelected,
    toggle,
  };
}
