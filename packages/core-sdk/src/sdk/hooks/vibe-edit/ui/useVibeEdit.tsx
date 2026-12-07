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
import { SelectModeAffordances } from './SelectModeAffordances.js';
import { useMarqueeSelection } from '../selection/useMarqueeSelection.js';
import {
  TYPE_ATTR,
  SELECTED_ATTR,
  HOVER_ATTR,
  WHOLE_CONTAINER_COVERAGE,
  type SelectedItem,
} from '../selection/types.js';
import type { SelectableNode } from '../selection/selectionGraph.js';
import {
  tagSelectionGraphLive,
  buildContextsFromNodes,
} from '../selection/selectionGraphEngine.js';
import { VibeEditPanel, type VibeEditChip } from './VibeEditPanel.js';
import { getTelemetryBuffer } from '../../../utils/telemetry/telemetryBuffer.js';
import { MAX_TELEMETRY_COUNT } from '../../../utils/telemetry/telemetryEvents.js';
import {
  diffSelection,
  recordSelectionDiff,
  selectionTypeMap,
  shouldReportAbandon,
} from '../selection/selectionTelemetry.js';
import {
  sendToHost,
  isVsCodeHost,
  submitEditToHost,
} from '../../../utils/HostCommunicationUtils.js';
import { WebviewMessageType } from '../../../webviewMessageTypes.js';
import type { ChatTarget, EditRequest, SpatialContext } from '../../../webviewMessageTypes.js';
import type { VibeEditComposerElement } from './composer/VibeEditComposer.js';
import { SELECT_ICON_PATHS } from './composer/iconPaths.js';
import { useVibeEditHostBridge } from '../kernel/useVibeEditHostBridge.js';
import {
  INITIAL_REVISION_STATE,
  advanceRevision,
  buildSelectionContent,
  isHostOwningChrome,
  isVibeEditAvailable as kernelAvailable,
  restoreItemsFromNodeIds,
  selectionRevisionKey,
} from '../kernel/vibeEditKernel.js';
import type { VibeEditSelectionSnapshot } from '../kernel/vibeEditTypes.js';
import type { VibeEditSelectionAnchor, VibeEditSessionState } from '../kernel/vibeEditTypes.js';
import './useVibeEdit.css';
import { sdkT } from '../../../i18n/messages';

/**
 * The VS-Code-only composer, lazily imported so it and its styling land in a
 * separate async chunk that only the VS Code host ever fetches. The classic web /
 * Builder Central path renders VibeEditPanel and never loads this chunk — see the
 * `panel` branch below and isVsCodeHost(). Declared at module scope so its lazy
 * identity is stable across renders.
 */
const VibeEditComposer = React.lazy(() => import('./composer/VibeEditComposer.js'));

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
  return kernelAvailable(nodes);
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
 * Toggle glyph: the Agentforce Vibes Select-to-Edit icon — a dashed marquee with
 * an outlined (hollow) pointer arrow. Shares its path data with the composer
 * header so the CTA and the "N selected" header always match.
 */
function ToggleIcon(): React.ReactElement {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      {SELECT_ICON_PATHS.map((d) => (
        <path key={d} d={d} fill="currentColor" />
      ))}
    </svg>
  );
}

/** Most `@apiName` mentions folded into the prompt before collapsing to "and N more". */
const MAX_PROMPT_MENTIONS = 20;
/** Total characters of mentions folded into the prompt, well under the host's prompt cap. */
const MAX_PROMPT_MENTION_CHARS = 2000;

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
  const selectLabel = options?.selectLabel ?? sdkT('vibeEdit.select');
  const selectingLabel = options?.selectingLabel ?? sdkT('vibeEdit.selecting');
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
  const [hostControlled, setHostControlled] = useState(false);
  const [sessionState, setSessionState] = useState<VibeEditSessionState>('inactive');
  const [sessionId, setSessionId] = useState('');
  const [hovered, setHovered] = useState<SelectedItem | null>(null);
  // Elements the in-progress marquee currently covers (bulk-selection preview).
  // Keyed by `type::id`; reflected onto the DOM as the dotted hover mark so the
  // user sees what WILL be selected while still dragging. Empty when not dragging.
  const [previewed, setPreviewed] = useState<SelectedItem[]>([]);
  const marquee = useMarqueeSelection();

  // --- Telemetry ---------------------------------------------------------------
  // Aggregate, anonymous usage counts (see utils/telemetry). Recorded from event
  // handlers and effects, never from a setState updater (StrictMode calls those
  // twice). Refs mirror the values the handlers need so they stay stable.
  const vibeEditAvailable = isVibeEditAvailable(nodes);
  const selectModeRef = useRef(false);
  const itemCountRef = useRef(0);
  const draftHasTextRef = useRef(false);
  const prevSelectionRef = useRef<Map<string, string>>(new Map());
  // Set just before a programmatic clear (exit select mode, successful submit) so
  // the resulting selection change is not counted as the user removing elements.
  const suppressSelectionDiffRef = useRef(false);
  // At most one promptAbandoned per select-mode session: pagehide can fire again
  // (for example a bfcache restore followed by another hide) and would otherwise
  // re-report the same draft.
  const abandonReportedRef = useRef(false);
  // True while a composer submit is awaiting the host, so toggling select mode
  // in that window is not reported as an abandon of a prompt that is being sent.
  const submittingRef = useRef(false);

  useEffect(() => {
    selectModeRef.current = selectMode;
  }, [selectMode]);

  const handleDraftChange = useCallback((hasText: boolean) => {
    draftHasTextRef.current = hasText;
  }, []);

  const reportAbandonIfNeeded = useCallback(() => {
    if (abandonReportedRef.current || submittingRef.current) {
      return;
    }
    const attachmentCount = Math.min(itemCountRef.current, MAX_TELEMETRY_COUNT);
    const hadText = draftHasTextRef.current;
    if (shouldReportAbandon({ attachmentCount, hadText })) {
      abandonReportedRef.current = true;
      getTelemetryBuffer().emitNow(
        'vibeEdit.promptAbandoned',
        { hadText: String(hadText) },
        { attachmentCount }
      );
    }
  }, []);

  // The next selection change is a programmatic clear, not the user removing
  // elements. Only armed when a clear will actually change something, so a stale
  // flag can never swallow a later real change.
  const suppressNextSelectionDiff = useCallback(() => {
    if (itemCountRef.current > 0) {
      suppressSelectionDiffRef.current = true;
    }
  }, []);

  // A successful submit ends select mode: flush the selection counts and record
  // the exit. Not an abandon.
  const recordSubmittedExit = useCallback(() => {
    const telemetry = getTelemetryBuffer();
    suppressNextSelectionDiff();
    telemetry.flush('vibeEdit.selection');
    if (selectModeRef.current) {
      selectModeRef.current = false;
      telemetry.emitNow('vibeEdit.selectMode', { action: 'exit' });
    }
  }, [suppressNextSelectionDiff]);

  // Count selection changes by element type. Programmatic clears are skipped.
  useEffect(() => {
    const diff = diffSelection(prevSelectionRef.current, marquee.items);
    prevSelectionRef.current = selectionTypeMap(marquee.items);
    itemCountRef.current = marquee.items.length;
    if (diff.added.length === 0 && diff.removed.length === 0) {
      return;
    }
    if (suppressSelectionDiffRef.current) {
      suppressSelectionDiffRef.current = false;
      return;
    }
    if (vibeEditAvailable) {
      recordSelectionDiff(getTelemetryBuffer(), diff);
    }
  }, [marquee.items, vibeEditAvailable]);

  // Page unload while select mode is on: report the abandoned prompt. Only
  // `pagehide` counts: a tab switch (visibilitychange) is not an abandon, the user
  // may come back and submit. The buffer's own listeners flush the aggregated counts.
  useEffect(() => {
    if (!vibeEditAvailable || typeof window === 'undefined') {
      return undefined;
    }
    const onPageHide = () => {
      if (selectModeRef.current) {
        reportAbandonIfNeeded();
      }
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [vibeEditAvailable, reportAbandonIfNeeded]);

  // NOTE: the VS Code composer's "applying" pulse is owned by VibeEditComposer,
  // driven by the composer's onEdit promise (see composerOnEdit below). The
  // classic web path has no pulse (its VibeEditPanel never had one).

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

  // Viewport box of the first selected element so a host-owned composer can sit
  // beside it. Measured after the selection marks land; re-measured on resize.
  const [anchor, setAnchor] = useState<VibeEditSelectionAnchor | null>(null);
  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }
    const first = marquee.items[0];
    // The anchor only feeds the v2 host snapshot, so measure only for a host that
    // claimed the session; VS Code and legacy hosts never pay for it.
    if (!hostControlled || !selectMode || !first) {
      setAnchor(null);
      return undefined;
    }
    const measure = () => {
      const el = graphTagRef.current.get(first.id);
      if (!el || !el.isConnected) {
        setAnchor(null);
        return;
      }
      const r = el.getBoundingClientRect();
      const next = {
        x: Math.round(r.left),
        y: Math.round(r.top),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
      setAnchor((prev) =>
        prev &&
        prev.x === next.x &&
        prev.y === next.y &&
        prev.width === next.width &&
        prev.height === next.height
          ? prev
          : next
      );
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [hostControlled, selectMode, marquee.items, nodes]);

  // The snapshot's `revision` is decided in exactly one place: it is bumped when
  // the snapshot CONTENT changes (selection, contexts or anchor) and is never
  // reset within a sessionId, so a host can order and dedupe on `revision` alone.
  // `advanceRevision` is pure, so it runs in render; the result is stored with the
  // React "adjust state during render" pattern (no ref write, no side effect), and
  // a StrictMode double render computes the same value both times.
  const [revisionState, setRevisionState] = useState(INITIAL_REVISION_STATE);
  const snapshotContent = useMemo(
    () =>
      sessionId
        ? buildSelectionContent({ sessionId, items: marquee.items, nodes, fileName, anchor })
        : null,
    [sessionId, marquee.items, nodes, fileName, anchor]
  );
  const nextRevisionState = snapshotContent
    ? advanceRevision(
        revisionState,
        snapshotContent.sessionId,
        selectionRevisionKey(snapshotContent)
      )
    : revisionState;
  if (nextRevisionState !== revisionState) {
    setRevisionState(nextRevisionState);
  }
  const snapshot = useMemo<VibeEditSelectionSnapshot | null>(
    () => (snapshotContent ? { ...snapshotContent, revision: nextRevisionState.revision } : null),
    [snapshotContent, nextRevisionState.revision]
  );

  // Host-owned chrome (App Studio) gets the Builder Central selection look. The
  // marker lives on <html> so the CSS can restyle the selection marks without
  // touching the VS Code / standalone appearance.
  const inIframe = typeof window !== 'undefined' && window.parent !== window;
  const hostOwnsChrome = isHostOwningChrome({ hostControlled, inIframe });
  useEffect(() => {
    if (!hostOwnsChrome || typeof document === 'undefined') {
      return undefined;
    }
    document.documentElement.setAttribute('data-mv-host-chrome', '');
    return () => document.documentElement.removeAttribute('data-mv-host-chrome');
  }, [hostOwnsChrome]);

  // Latest state the host asked for. Read by restoreSelection so a restore that
  // arrives in the same tick as a set-edit-state sees that state, not a stale render.
  const hostStateRef = useRef<VibeEditSessionState>('inactive');

  const applyHostState = useCallback(
    (nextSessionId: string, state: VibeEditSessionState) => {
      hostStateRef.current = state;
      setHostControlled(true);
      setSessionId(nextSessionId);
      setSessionState(state);
      const nextSelect = state === 'selecting';
      setSelectMode(nextSelect);
      if (state === 'inactive') {
        marquee.clear();
        setHovered(null);
        setPreviewed([]);
      }
    },
    [marquee]
  );

  // Returns how many of `nodeIds` resolved. When ids were requested but none
  // resolve, nothing changes (the current selection and state are kept) and the
  // handler answers the host with an error. A restore never leaves `locked`; from
  // `inactive` it arms `selecting` so the restored chips are visible.
  const restoreSelection = useCallback(
    (nextSessionId: string, nodeIds: readonly string[]): number => {
      const items = restoreItemsFromNodeIds(nodeIds, nodes);
      if (nodeIds.length > 0 && items.length === 0) {
        return 0;
      }
      setHostControlled(true);
      setSessionId(nextSessionId);
      if (hostStateRef.current !== 'locked') {
        hostStateRef.current = 'selecting';
        setSessionState('selecting');
        setSelectMode(true);
      }
      marquee.replace(items);
      return items.length;
    },
    [marquee, nodes]
  );

  useVibeEditHostBridge({
    nodes,
    sessionState,
    snapshot,
    applyHostState,
    restoreSelection,
  });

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
        recordSubmittedExit();
        marquee.clear();
        setSelectMode(false);
      }
      return sent;
    },
    [contexts, marquee, recordSubmittedExit]
  );

  // The engine's selection, projected into the shape the composer wants
  // (id + type + label + data). Built per-item straight from the nodes so each
  // element carries its own id (SpatialContext has none); items whose id has no
  // node are dropped, mirroring buildContextsFromNodes.
  const composerElements = useMemo<VibeEditComposerElement[]>(
    () =>
      marquee.items.flatMap((item) => {
        const [ctx] = buildContextsFromNodes([item], nodes, fileName);
        if (!ctx) {
          return [];
        }
        return [
          {
            id: item.id,
            elementType: ctx.elementType,
            label: chipFor(ctx).label,
            // The element's structured SpatialContext payload.
            data: ctx as unknown as Record<string, unknown>,
          },
        ];
      }),
    [marquee.items, nodes, fileName, chipFor]
  );

  // Resolve a selected element's live DOM node for the composer: the engine's
  // tag map first (kept live by the MutationObserver), falling back to a direct
  // data-mv-id lookup for nodes outside the tagger's current set. Used for the
  // popover anchor rect and ProcessingPulseOverlay's per-frame measurement.
  const nodeFor = useCallback((id: string): HTMLElement | null => {
    const tagged = graphTagRef.current.get(id);
    if (tagged) {
      return tagged;
    }
    if (typeof document === 'undefined') {
      return null;
    }
    const escaped =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(id) : id;
    return document.querySelector<HTMLElement>(`[data-mv-id="${escaped}"]`);
  }, []);

  // The composer's edit dispatch. Rebuilds the SpatialContext attachments
  // straight from the ids the composer hands back (which reflect any chips the
  // user deleted), carries the composer's chatTarget, and hands off via the SAME
  // SUBMIT_EDIT emit as the web path. Resolving the promise lets the composer
  // clear its draft; THROWING drives its inline error (draft kept to retry). We resolve
  // on a successful host handoff — the host owns the asynchronous edit from here
  // (there is no completion ack wired back, so "success" means "accepted").
  const getTaggedElementsRef = useRef(() => Array.from(graphTagRef.current.values()));
  const toggleRef = useRef<HTMLButtonElement>(null);
  const focusToggle = useCallback(() => toggleRef.current?.focus(), []);

  const composerOnEdit = useCallback(
    async (
      elementIds: string[],
      instruction: string,
      chatTarget: ChatTarget
    ): Promise<void | { chatId?: string; chatLabel?: string }> => {
      const items = elementIds.map((id) => ({ type: '', id }));
      const attachments = buildContextsFromNodes(items, nodes, fileName);
      // The composer renders selections as chips outside the instruction text,
      // so fold them back in as leading `@apiName` mentions — the chat bubble
      // then reads like a normal @mention and the agent sees which elements.
      // Capped: the host truncates the prompt's tail, which is the instruction.
      const shown: string[] = [];
      let mentionChars = 0;
      for (const a of attachments.slice(0, MAX_PROMPT_MENTIONS)) {
        const mention = `@${a.apiName}`;
        if (shown.length > 0 && mentionChars + mention.length + 1 > MAX_PROMPT_MENTION_CHARS) {
          break;
        }
        shown.push(mention);
        mentionChars += mention.length + 1;
      }
      const hidden = attachments.length - shown.length;
      const mentions = (hidden > 0 ? [...shown, `and ${hidden} more`] : shown).join(' ');
      const request: EditRequest = {
        prompt: [mentions, instruction.trim()].filter((part) => part.length > 0).join(' '),
        attachments,
        chatTarget,
        selectionIds: elementIds,
      };
      let response: Awaited<ReturnType<typeof submitEditToHost>>;
      submittingRef.current = true;
      try {
        response = await submitEditToHost(request);
      } finally {
        submittingRef.current = false;
      }
      const { result } = response;
      // Mirror the web path: clear the selection and leave select-mode on a
      // successful handoff. The composer's pulse keeps its own
      // id snapshot, so the applying pulse survives this clear.
      recordSubmittedExit();
      marquee.clear();
      setSelectMode(false);
      return result.conversationId ? { chatId: result.conversationId } : undefined;
    },
    [nodes, fileName, marquee, recordSubmittedExit]
  );

  // Mirror a composer chip-delete back to the engine: drop the matching item
  // from the one unified selection set. The SelectionBridge guards against the
  // reverse (engine-driven) removals bouncing back, so this never loops.
  const handleComposerDeselect = useCallback(
    (id: string) => {
      const item = marquee.items.find((it) => it.id === id);
      if (item) {
        marquee.toggle(item);
      }
    },
    [marquee]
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
    const telemetry = getTelemetryBuffer();
    if (!selectModeRef.current) {
      selectModeRef.current = true;
      abandonReportedRef.current = false;
      telemetry.emitNow('vibeEdit.selectMode', { action: 'enter' });
      setSelectMode(true);
      return;
    }
    // Leaving select-mode clears the selection (matches prior plugin behavior)
    // and drops any lingering hover / marquee preview so no outline persists.
    // Telemetry reads the selection and draft BEFORE the clear, and the clear
    // itself is not counted as the user removing elements.
    selectModeRef.current = false;
    reportAbandonIfNeeded();
    suppressNextSelectionDiff();
    marquee.clear();
    setHovered(null);
    setPreviewed([]);
    setSelectMode(false);
    telemetry.flush('vibeEdit.selection');
    telemetry.emitNow('vibeEdit.selectMode', { action: 'exit' });
  }, [marquee, reportAbandonIfNeeded, suppressNextSelectionDiff]);

  // Graceful degradation: when the host forwarded no selectable nodes, vibe-edit
  // is gated off (or unsupported) for this host/file — render NOTHING (no toggle,
  // overlay, or panel) so the visualization is a plain diagram. Placed after all
  // hook calls above to keep hook order stable across renders (rules of hooks);
  // only the returned UI is withheld.
  if (!vibeEditAvailable) {
    return {
      toggleButton: null,
      overlay: null,
      panel: null,
      selectMode: false,
      isSelected: () => false,
      toggle: () => {},
    };
  }

  // The iframe retains its established control until a v2 host explicitly claims
  // the session. This keeps legacy hosts functional while guaranteeing that a
  // negotiated host owns the only visible edit control.
  const hideEmbeddedChrome = hostOwnsChrome;
  const toggleButtonEl = (
    <button
      ref={toggleRef}
      className={`mv-vibe-edit-toggle ${selectMode ? 'mv-vibe-edit-toggle--active' : ''}`}
      onClick={handleToggleSelectMode}
      aria-label={sdkT('vibeEdit.toggleTitle')}
      title={sdkT('vibeEdit.toggleTitle')}
      type="button"
    >
      <ToggleIcon />
      <span>{selectMode ? selectingLabel : selectLabel}</span>
    </button>
  );

  // In the VS Code host, portal the toggle into the header-bar slot so it renders
  // next to the filename (design placement). Where no slot is resolved (web hosts,
  // or `toggleInline`), it renders inline wherever the plugin mounts `toggleButton`.
  const toggleButtonNode = headerSlot ? createPortal(toggleButtonEl, headerSlot) : toggleButtonEl;
  const toggleButton = hideEmbeddedChrome ? null : toggleButtonNode;

  // Builder Central / Codey Studio only (the host owns the chrome there): replay
  // the "select any element" toast + glow each time select mode arms. VS Code and
  // legacy hosts keep their established, cue-free behaviour.
  // Stable identity: SelectModeAffordances reads it through a ref, but a stable
  // function keeps that contract safe if it ever starts subscribing on identity.
  const getTaggedElements = getTaggedElementsRef.current;
  const overlay = (
    <>
      {hideEmbeddedChrome ? (
        <SelectModeAffordances active={selectMode} getElements={getTaggedElements} />
      ) : null}
      <MarqueeSelection
        active={selectMode}
        selected={marquee.selected}
        onReplace={marquee.replace}
        onAdd={marquee.add}
        onToggle={marquee.toggle}
        onClear={marquee.clear}
        clearOnEmptyClick={!hideEmbeddedChrome}
        wholeContainerCoverage={hideEmbeddedChrome ? WHOLE_CONTAINER_COVERAGE : undefined}
        onActivate={onActivate ? (item) => onActivate(item.id) : undefined}
        onHover={setHovered}
        onMarqueePreview={setPreviewed}
      />
    </>
  );

  // VS Code renders the Select-to-Edit composer (lazily loaded so it stays out
  // of the web bundles); every other host keeps the
  // classic VibeEditPanel unchanged, which emits no chatTarget (the host then
  // reuses the session conversation). The engine's selection is the single
  // source of truth both consume (composerElements vs chips both derive from
  // marquee.items), so the two panels never drift. The composer stays mounted
  // regardless of selectMode so the post-send pulse can play out.
  let panelNode: React.ReactNode;
  if (isVsCodeHost()) {
    panelNode = (
      <React.Suspense fallback={null}>
        <VibeEditComposer
          elements={composerElements}
          active={selectMode}
          nodeFor={nodeFor}
          onEdit={composerOnEdit}
          onDeselect={handleComposerDeselect}
          onSent={focusToggle}
          onClose={focusToggle}
          onDraftChange={handleDraftChange}
        />
      </React.Suspense>
    );
  } else {
    panelNode = (
      <VibeEditPanel
        chips={chips}
        onSubmit={handleSubmit}
        onClear={marquee.clear}
        onRemove={handleRemove}
        placeholder={placeholder}
        onDraftChange={handleDraftChange}
      />
    );
  }
  const panel = hideEmbeddedChrome ? null : panelNode;

  return {
    toggleButton,
    overlay,
    panel,
    selectMode,
    isSelected: marquee.isSelected,
    toggle,
  };
}
