/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { SelectableElementDescriptor } from './useSmartAutoMarqueeSelection.js';
import { SELECTABLE_ATTR, TYPE_ATTR, ID_ATTR } from './types.js';
import { mergeExclusionRules, isExcluded } from './zeroCode/exclusionRules.js';
import { generateId } from './zeroCode/semanticIdGenerator.js';

/**
 * Auto-tag phase: discovers elements matching descriptors and applies data-mv-* tags.
 *
 * For each descriptor:
 * 1. Find all DOM elements matching the selector
 * 2. Extract semantic ID from each element (via getId)
 * 3. Apply data-mv-selectable, data-mv-type, data-mv-id tags
 * 4. Return map of discovered elements for later context building
 *
 * Uses "ancestor-wins" rule: if both parent and child match the same descriptor,
 * only the parent gets tagged (prevents nested selections of same type).
 *
 * @param descriptors - Element type descriptors from smart discovery
 * @param exclude - CSS selectors to exclude from tagging
 * @returns Map of {type::id => HTMLElement} for all tagged elements
 */
export function autoTagElements(
  descriptors: SelectableElementDescriptor[],
  exclude: string[] = []
): Map<string, HTMLElement> {
  const elementMap = new Map<string, HTMLElement>();

  if (typeof document === 'undefined') {
    // SSR: no DOM available
    return elementMap;
  }

  // Merge the plugin's exclude selectors onto the built-in chrome defaults
  // (toolbar / toggle / marquee overlay / prompt panel / aria-hidden). Computed
  // once per pass so every descriptor's matches are filtered consistently.
  const exclusionRules = mergeExclusionRules(exclude);

  try {
    const root = document.documentElement;

    for (const descriptor of descriptors) {
      try {
        // Find all elements matching this descriptor's selector
        const matches = root.querySelectorAll(descriptor.selector);

        for (let i = 0; i < matches.length; i++) {
          const htmlElement = matches.item(i) as HTMLElement;

          // Skip UI chrome and any plugin-excluded element (honors
          // matchDescendants so an element inside excluded chrome is skipped too).
          if (isExcluded(htmlElement, exclusionRules)) {
            continue;
          }

          // Extract ID using descriptor's getId function, falling back to a
          // stable generated id (explicit → data-mv-id → path-hash) when the
          // element carries no usable id. This is why id-less / random-id
          // elements (e.g. FlexiPage rows) still become selectable.
          let id: string;
          try {
            id = descriptor.getId(htmlElement) || generateId(htmlElement).id;
          } catch (err) {
            // eslint-disable-next-line no-console
            console.warn(`getId failed for type '${descriptor.type}':`, err);
            id = generateId(htmlElement).id;
          }

          if (!id) {
            continue;
          } // Defensive: generateId always returns non-empty, but guard anyway.

          const key = `${descriptor.type}::${id}`;

          // Ancestor-wins: if parent is already tagged with same type/id, skip child
          let parentTagged = false;
          let parent = htmlElement.parentElement;
          while (parent && parent !== root) {
            const parentKey = `${descriptor.type}::${descriptor.getId(parent)}`;
            if (elementMap.has(parentKey) && elementMap.get(parentKey) === parent) {
              parentTagged = true;
              break;
            }
            parent = parent.parentElement;
          }

          if (parentTagged) {
            continue;
          }

          // Apply data-mv-* tags
          htmlElement.setAttribute(SELECTABLE_ATTR, '');
          htmlElement.setAttribute(TYPE_ATTR, descriptor.type);
          htmlElement.setAttribute(ID_ATTR, id);

          // Store in map for later context building
          elementMap.set(key, htmlElement);
        }
      } catch (err) {
        // eslint-disable-next-line no-console
        console.warn(`Tagging failed for type '${descriptor.type}':`, err);
      }
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('Auto-tagging: root query failed', err);
  }

  return elementMap;
}

/**
 * Remove the data-mv-* tags this module applies, from every element in `map`,
 * then empty the map. Used on teardown (select-mode off / unmount) so tags
 * never linger into normal navigation.
 */
export function clearAutoTags(map: Map<string, HTMLElement>): void {
  for (const element of map.values()) {
    element.removeAttribute(SELECTABLE_ATTR);
    element.removeAttribute(TYPE_ATTR);
    element.removeAttribute(ID_ATTR);
  }
  map.clear();
}

/**
 * Keep elements auto-tagged across DOM churn. Plugins re-render their selectable
 * DOM constantly (React Flow mounts/unmounts nodes on pan/filter/relayout, tree
 * views expand/collapse), and the marquee hit-test reads `[data-mv-selectable]`
 * *live* at gesture time — so a one-shot {@link autoTagElements} pass is not
 * enough: freshly-mounted elements would be untagged and therefore unselectable.
 *
 * This sets up a MutationObserver that re-runs tagging whenever nodes are added
 * or removed under the document root. The shared `elementMap` is mutated in
 * place so the caller can read it for context building.
 *
 * IMPORTANT: the observer watches childList/subtree only — NOT attributes.
 * Watching attributes would observe our own setAttribute calls and loop forever.
 *
 * @param descriptors - Element type descriptors
 * @param elementMap  - Caller-owned map, kept in sync with the live DOM
 * @param exclude     - CSS selectors to exclude from tagging
 * @returns a cleanup function that disconnects the observer and clears all tags.
 */
export function autoTagElementsLive(
  descriptors: SelectableElementDescriptor[],
  elementMap: Map<string, HTMLElement>,
  exclude: string[] = []
): () => void {
  const syncMap = (next: Map<string, HTMLElement>): void => {
    // Untag elements no longer discovered (e.g. filtered out / unmounted), so a
    // stale id can't be hit-tested after its element changed identity.
    for (const [key, el] of elementMap) {
      if (next.get(key) !== el) {
        el.removeAttribute(SELECTABLE_ATTR);
        el.removeAttribute(TYPE_ATTR);
        el.removeAttribute(ID_ATTR);
      }
    }
    elementMap.clear();
    next.forEach((el, key) => elementMap.set(key, el));
  };

  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
    // SSR / non-DOM: tag once best-effort, nothing to observe.
    syncMap(autoTagElements(descriptors, exclude));
    return () => clearAutoTags(elementMap);
  }

  // Re-tagging is idempotent: setAttribute on an already-tagged element is a
  // no-op and ancestor-wins is recomputed from scratch each pass.
  const retag = (): void => syncMap(autoTagElements(descriptors, exclude));

  retag();

  const observer = new MutationObserver(() => retag());
  observer.observe(document.documentElement, { childList: true, subtree: true });

  return () => {
    observer.disconnect();
    clearAutoTags(elementMap);
  };
}
