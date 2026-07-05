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

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MarqueeSelection } from './selection/MarqueeSelection.js';
import { useMarqueeSelection } from './selection/useMarqueeSelection.js';
import { SELECTABLE_ATTR, TYPE_ATTR, ID_ATTR, type SelectedItem } from './selection/types.js';
import { autoTagElementsLive } from './selection/autoDOMMarker.js';
import { buildContextsForSelection } from './selection/autoContextBuilder.js';
import { smartDiscoverElements } from './selection/smartDiscovery.js';
import type { SelectableElementDescriptor } from './selection/useSmartAutoMarqueeSelection.js';
import { resolveVibeEditFlags, type VibeEditFlags } from './selection/zeroCode/vibeEditFlags.js';
import { VibeEditPanel, type VibeEditChip } from './vibeEdit/VibeEditPanel.js';
import { sendToHost, WebviewMessageType } from '@salesforce/metadata-core-sdk';
import type { EditRequest, SpatialContext } from '@salesforce/metadata-core-sdk';
import './useVibeEdit.css';

/**
 * The plugin-specific selection spec. Three forms, in decreasing explicitness —
 * precedence is `map` > `descriptors` > auto (zero-code):
 *
 *  - `map` (manual) — the plugin tags its own DOM via getSelectableProps(...) and
 *    supplies a mapper turning the raw selection into SpatialContext[]. This is
 *    the original form (ARCHITECTURE.md §5).
 *
 *  - `descriptors` (smart, Phase 3) — the plugin instead declares, per element
 *    type, a CSS selector + an id extractor (over semantic data-*-id attributes
 *    it already renders) + an optional buildContext. The hook then auto-tags the
 *    matching DOM with data-mv-* (kept live across re-renders) and builds context
 *    from each descriptor's buildContext. With this form the plugin no longer
 *    hand-stamps data-mv-* and getSelectableProps() is a no-op.
 *
 *  - **auto / zero-code (Phase 4, default)** — the plugin supplies NEITHER `map`
 *    NOR `descriptors` (or omits `spec` entirely). The hook infers descriptors
 *    from the semantic `data-*-id` attributes the plugin already renders
 *    (smartDiscoverElements), auto-tags, and builds context — zero plugin config.
 *    Gated by the `autoDiscoveryEnabled` feature flag; when the flag is off and
 *    no `map`/`descriptors` are given, the hook is inert (dev warning only).
 *
 * The auto path can be tuned without writing a mapper via `autoExclude`
 * (extra CSS selectors to skip) and `customBuildContext` (per-type context
 * override — the irreducible escape hatch, e.g. Schema's computed file path).
 */
export interface VibeEditSpec<TData> {
  /**
   * Code escape-hatch (manual tagging). Maps the raw selection (in
   * selection/insertion order) plus the plugin's data into one SpatialContext
   * per selected element.
   */
  map?: (selected: SelectedItem[], data: TData) => SpatialContext[];
  /**
   * Smart auto-discovery descriptors (Phase 3). Each describes one selectable
   * element type; the hook auto-tags + auto-builds context from them, so the
   * plugin drops its manual data-mv-* tagging.
   */
  descriptors?: SelectableElementDescriptor[];
  /**
   * Auto-path tuning (zero-code): extra CSS selectors to exclude from discovery
   * beyond the built-in UI-chrome defaults. Ignored when `map`/`descriptors` set.
   */
  autoExclude?: string[];
  /**
   * Auto-path tuning (zero-code): per-type context builders. Lets a plugin inject
   * rich, data-backed SpatialContext (e.g. a computed source file path) for a
   * type while still getting auto-discovery for free — the irreducible escape
   * hatch. Ignored when `map`/`descriptors` set.
   */
  customBuildContext?: {
    [type: string]: (element: HTMLElement, data: TData) => SpatialContext | null | undefined;
  };
  /**
   * Override the resolved feature flags for this hook instance (e.g. force the
   * auto path on/off regardless of env). Rarely needed; defaults are safe.
   */
  flags?: Partial<VibeEditFlags>;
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
  /**
   * The plugin-specific selection spec. Optional: omit it entirely for the
   * zero-code auto path (`useVibeEdit({ data })`).
   */
  spec?: VibeEditSpec<TData>;
  /** Optional UI ergonomics. */
  options?: UseVibeEditOptions;
}): UseVibeEditResult {
  const { data, spec = {}, options } = args;
  const { map, descriptors, autoExclude, customBuildContext, flags } = spec;
  const placeholder = options?.placeholder;
  const selectLabel = options?.selectLabel ?? 'Select';
  const selectingLabel = options?.selectingLabel ?? 'Selecting';
  const chipFor = options?.chipFor ?? defaultChipFor;

  const resolvedFlags = useMemo(() => resolveVibeEditFlags(flags), [flags]);

  const [selectMode, setSelectMode] = useState(false);
  const marquee = useMarqueeSelection();

  // Resolve which selection path is active, honoring precedence
  // map > descriptors > auto (zero-code). The auto path infers descriptors from
  // the semantic data-*-id attributes the plugin already renders, so a plugin
  // that supplies neither map nor descriptors gets selection for free — gated by
  // the autoDiscoveryEnabled flag. `effectiveDescriptors` unifies the Phase-3
  // (explicit) and Phase-4 (auto) descriptor paths so the tag/context logic
  // below is identical for both.
  const usingMap = !!map;
  const autoActive = !usingMap && !descriptors && resolvedFlags.autoDiscoveryEnabled;
  const effectiveDescriptors = useMemo<SelectableElementDescriptor[]>(() => {
    if (usingMap) {
      return [];
    }
    if (descriptors && descriptors.length > 0) {
      return descriptors;
    }
    if (autoActive) {
      return smartDiscoverElements({
        customBuildContext: customBuildContext as
          | { [type: string]: (el: HTMLElement, d: unknown) => SpatialContext | null | undefined }
          | undefined,
      });
    }
    return [];
  }, [usingMap, descriptors, autoActive, customBuildContext]);

  const smart = effectiveDescriptors.length > 0;

  // Dev-time nudge: no selection source at all (no map, no descriptors, flag off)
  // means the hook is inert. Warn once so the plugin author isn't left guessing.
  const warnedInertRef = useRef(false);
  useEffect(() => {
    if (!usingMap && !smart && !warnedInertRef.current) {
      warnedInertRef.current = true;
      console.warn(
        'useVibeEdit: no spec.map, no spec.descriptors, and auto-discovery is ' +
          'disabled — selection is inert. Enable the auto path or provide a spec.'
      );
    }
  }, [usingMap, smart]);

  // Smart path: auto-tag the plugin's DOM with data-mv-* while select-mode is on,
  // kept live across the plugin's re-renders (React Flow node churn, tree
  // expand/collapse) so the marquee hit-test always sees current elements. The
  // map is the source of truth for which elements exist + their context.
  //
  // The effect (re)subscribes the MutationObserver only when the selectable
  // STRUCTURE changes — a signature of each descriptor's type+selector — not on
  // every render. This matters because a plugin commonly passes `descriptors` or
  // `autoExclude` as inline literals (new array identity each render); depending
  // on identity would tear down and rebuild the observer every render, stripping
  // all data-mv-* tags mid-gesture and dropping marquee selections. Latest
  // descriptors/exclude are read from refs so the live re-tagger always uses
  // current values without forcing a re-subscribe.
  const elementMapRef = useRef<Map<string, HTMLElement>>(new Map());
  const descriptorsRef = useRef(effectiveDescriptors);
  descriptorsRef.current = effectiveDescriptors;
  const autoExcludeRef = useRef(autoExclude);
  autoExcludeRef.current = autoExclude;
  const structureSignature = useMemo(
    () =>
      effectiveDescriptors.map((d) => `${d.type}:${d.selector}`).join('|') +
      `#${(autoExclude ?? []).join(',')}`,
    [effectiveDescriptors, autoExclude]
  );
  useEffect(() => {
    if (!smart || !selectMode) {
      return;
    }
    const cleanup = autoTagElementsLive(
      descriptorsRef.current,
      elementMapRef.current,
      autoExcludeRef.current
    );
    return cleanup;
    // NOTE: structureSignature (not the array identities) intentionally gates
    // re-subscription; effectiveDescriptors/autoExclude are read from refs so the
    // live re-tagger uses current values without forcing an observer rebuild.
  }, [smart, selectMode, structureSignature]);

  // Map the raw selection → SpatialContext[] once; both chips and the handoff
  // derive from it so they never drift. Smart/auto paths build from descriptors'
  // buildContext (via the auto-tagged element map); manual path calls spec.map.
  const contexts = useMemo<SpatialContext[]>(() => {
    if (smart) {
      return buildContextsForSelection(
        marquee.items,
        elementMapRef.current,
        effectiveDescriptors,
        data
      );
    }
    return map ? map(marquee.items, data) : [];
  }, [smart, effectiveDescriptors, map, marquee.items, data]);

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
      // In smart mode the hook auto-tags the DOM, so this is inert (the plugin
      // may still spread it harmlessly during migration). In manual mode it
      // stamps the data-mv-* contract while select-mode is on.
      selectMode && !smart
        ? { [SELECTABLE_ATTR]: '', [TYPE_ATTR]: type, [ID_ATTR]: id }
        : {},
    [selectMode, smart]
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
