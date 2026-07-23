/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { useCallback, useMemo, useState } from 'react';
import { itemKey } from './selectionGeometry.js';
import type { SelectedItem } from './types.js';

export interface MarqueeSelectionApi {
  /** Selected items keyed by `type::id`. */
  selected: Map<string, SelectedItem>;
  /** Ordered list of selected items (insertion order). */
  items: SelectedItem[];
  /** Replace the whole selection. */
  replace: (items: SelectedItem[]) => void;
  /** Add items (no removal). */
  add: (items: SelectedItem[]) => void;
  /** Toggle a single item. */
  toggle: (item: SelectedItem) => void;
  /** Clear everything. */
  clear: () => void;
  /** True if a given type::id is selected. */
  isSelected: (type: string, id: string) => boolean;
}

/**
 * Owns the marquee selection set and exposes the four mutators the overlay
 * drives, plus an isSelected() helper plugins use to style elements. Pure
 * state — no DOM access — so it's trivially testable and renderer-agnostic.
 */
export function useMarqueeSelection(): MarqueeSelectionApi {
  const [selected, setSelected] = useState<Map<string, SelectedItem>>(new Map());

  const replace = useCallback((items: SelectedItem[]) => {
    const next = new Map<string, SelectedItem>();
    for (const it of items) {
      next.set(itemKey(it), it);
    }
    setSelected(next);
  }, []);

  const add = useCallback((items: SelectedItem[]) => {
    setSelected((prev) => {
      const next = new Map(prev);
      for (const it of items) {
        next.set(itemKey(it), it);
      }
      return next;
    });
  }, []);

  const toggle = useCallback((item: SelectedItem) => {
    setSelected((prev) => {
      const next = new Map(prev);
      const key = itemKey(item);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.set(key, item);
      }
      return next;
    });
  }, []);

  const clear = useCallback(() => setSelected(new Map()), []);

  const isSelected = useCallback(
    (type: string, id: string) => selected.has(`${type}::${id}`),
    [selected]
  );

  const items = useMemo(() => Array.from(selected.values()), [selected]);

  return { selected, items, replace, add, toggle, clear, isSelected };
}
