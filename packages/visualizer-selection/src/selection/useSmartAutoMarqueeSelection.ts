/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { useEffect, useMemo, useRef } from 'react';
// Canonical selection contract lives in core-sdk (single source of truth for the
// postMessage payload). Re-export it here so the selection engine's internal
// modules can keep importing `SpatialContext` from this module unchanged, while
// there is exactly ONE definition across the codebase.
import type { SpatialContext } from '@salesforce/metadata-core-sdk';
import { useMarqueeSelection, type MarqueeSelectionApi } from './useMarqueeSelection.js';
import { SELECTABLE_ATTR, TYPE_ATTR, ID_ATTR } from './types.js';
import { smartDiscoverElements } from './smartDiscovery.js';
import { autoTagElements } from './autoDOMMarker.js';
import { buildContextsForSelection } from './autoContextBuilder.js';

/**
 * Plugin declares selectable element discovery rules.
 * Hook infers structure from existing data attributes (e.g., data-object-id, data-field-id).
 */
export interface SelectableElementDescriptor {
  /** Semantic type inferred from attribute name (e.g., 'object' from 'data-object-id'). */
  type: string;
  /** CSS selector to find elements with this semantic type. */
  selector: string;
  /** Extract stable, unique ID from matched element (e.g., el.dataset.objectId). */
  getId: (element: HTMLElement) => string;
  /** Optional: extract label for chip display. Default: getId result. */
  getLabel?: (element: HTMLElement) => string;
  /** Optional: chip variant ('default' | 'primary'). Default: 'default'. */
  getVariant?: (element: HTMLElement) => 'default' | 'primary';
  /**
   * Optional: build plugin-specific SpatialContext for this element.
   * Receives element and plugin data. Return null to use auto-generated context.
   */
  buildContext?: (element: HTMLElement, data: unknown) => SpatialContext | null | undefined;
}

/**
 * Options for smart auto-discovery hook.
 * Plugin can provide data, select mode, and optional customization.
 */
export interface UseSmartAutoMarqueeSelectionOptions<T = unknown> {
  /** Plugin's data context (used for context building). */
  data: T;
  /** Whether selection mode is active. */
  selectMode: boolean;
  /** Optional: CSS selectors to exclude from selection. */
  exclude?: string[];
  /** Optional: override smart attribute inference for specific types. */
  customExtractors?: {
    [type: string]: (element: HTMLElement) => string;
  };
  /**
   * Optional: per-type plugin context builders. Lets a plugin inject rich,
   * data-backed SpatialContext (e.g. a computed source file path) for a type
   * while still getting auto-discovery + auto-tagging for free. Without it the
   * context for that type is purely DOM-derived.
   */
  customBuildContext?: {
    [type: string]: (element: HTMLElement, data: unknown) => SpatialContext | null | undefined;
  };
}

/**
 * Chip to display in VibeEditPanel.
 */
export interface VibeEditChip {
  label: string;
  variant?: 'default' | 'primary';
}

/**
 * SpatialContext is the canonical selection payload, defined once in core-sdk
 * (`webviewMessageTypes.ts`) and re-exported here so selection modules and
 * plugin consumers resolve the same type. See the import at the top of this file.
 */
export type { SpatialContext };

/**
 * Return value from smart auto-discovery hook.
 * Includes selection state (from useMarqueeSelection) plus auto-generated chips and contexts.
 */
export interface AutoMarqueeSelectionApi extends MarqueeSelectionApi {
  /** Auto-generated chips for VibeEditPanel. */
  chips: VibeEditChip[];
  /** Auto-generated SpatialContext[] for submission. */
  contexts: SpatialContext[];
  /** Validation error (if auto-discovery failed). */
  error?: string;
}

/**
 * Smart Auto-Discovery Hook for Marquee Selection
 *
 * Intelligently infers selectable elements from existing data attributes.
 * No plugin code required by default — hook discovers, tags, and builds context.
 *
 * How it works:
 * 1. Auto-discovers elements with semantic data attributes (data-object-id, data-field-id, etc.)
 * 2. Infers semantic types from attribute names
 * 3. Extracts semantic IDs from attribute values
 * 4. Auto-tags elements with data-mv-selectable, data-mv-type, data-mv-id
 * 5. Builds SpatialContext from plugin data + element info
 * 6. Generates chips for VibeEditPanel
 *
 * Result: Zero plugin code for basic selection; optional customization for edge cases.
 *
 * @param options - Configuration (data, selectMode, optional exclude/customExtractors)
 * @returns AutoMarqueeSelectionApi with selection state, chips, and contexts
 *
 * @example
 * const { items, chips, contexts } = useSmartAutoMarqueeSelection({
 *   data: schemaData,
 *   selectMode: true,
 * });
 * // Hook auto-discovers objects and fields, generates chips and contexts
 */
export function useSmartAutoMarqueeSelection<T = unknown>(
  options: UseSmartAutoMarqueeSelectionOptions<T>
): AutoMarqueeSelectionApi {
  const {
    data,
    selectMode,
    exclude = [],
    customExtractors = {},
    customBuildContext = {},
  } = options;

  // Get base marquee selection API
  const marquee = useMarqueeSelection();

  // Keep track of discovered elements for context building
  const elementMapRef = useRef<Map<string, HTMLElement>>(new Map());
  const descriptorsRef = useRef<SelectableElementDescriptor[]>([]);

  // Smart discovery: infer descriptors from data attributes
  const descriptors = useMemo(() => {
    if (!selectMode) {
      return [];
    }
    return smartDiscoverElements({ customExtractors, customBuildContext });
  }, [selectMode, customExtractors, customBuildContext]);

  // Store descriptors for later use
  useEffect(() => {
    descriptorsRef.current = descriptors;
  }, [descriptors]);

  // Auto-tag phase: apply data-mv-* attributes to discovered elements
  useEffect(() => {
    if (!selectMode || descriptors.length === 0) {
      return;
    }

    const elementMap = autoTagElements(descriptors, exclude);
    elementMapRef.current = elementMap;

    return () => {
      // Cleanup: remove tags on unmount or selectMode change
      for (const element of elementMap.values()) {
        element.removeAttribute(SELECTABLE_ATTR);
        element.removeAttribute(TYPE_ATTR);
        element.removeAttribute(ID_ATTR);
      }
      elementMapRef.current.clear();
    };
  }, [selectMode, descriptors, exclude]);

  // Build chips from selection
  const chips = useMemo(() => {
    if (!selectMode || marquee.items.length === 0) {
      return [];
    }

    const chipList: VibeEditChip[] = [];
    for (const item of marquee.items) {
      const element = elementMapRef.current.get(`${item.type}::${item.id}`);
      if (!element) {
        continue;
      }

      const descriptor = descriptorsRef.current.find((d) => d.type === item.type);
      if (!descriptor) {
        continue;
      }

      const label = descriptor.getLabel?.(element) || item.id;
      const variant = descriptor.getVariant?.(element) || 'default';

      chipList.push({ label, variant });
    }

    return chipList;
  }, [selectMode, marquee.items]);

  // Build contexts from selection
  const contexts = useMemo(() => {
    if (!selectMode || marquee.items.length === 0) {
      return [];
    }

    return buildContextsForSelection(
      marquee.items,
      elementMapRef.current,
      descriptorsRef.current,
      data
    );
  }, [selectMode, marquee.items, data]);

  return {
    ...marquee,
    chips,
    contexts,
    error: undefined,
  };
}
