/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { SelectableElementDescriptor } from './useSmartAutoMarqueeSelection.js';
import { SELECTABLE_ATTR, TYPE_ATTR, ID_ATTR } from './types.js';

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

  try {
    const root = document.documentElement;

    for (const descriptor of descriptors) {
      try {
        // Find all elements matching this descriptor's selector
        const matches = root.querySelectorAll(descriptor.selector);

        for (let i = 0; i < matches.length; i++) {
          const htmlElement = matches.item(i) as HTMLElement;

          // Skip if element matches any exclude selector
          let shouldExclude = false;
          for (const excludeSelector of exclude) {
            if (htmlElement.matches(excludeSelector)) {
              shouldExclude = true;
              break;
            }
          }
          if (shouldExclude) {
            continue;
          }

          // Extract ID using descriptor's getId function
          let id: string;
          try {
            id = descriptor.getId(htmlElement);
          } catch (err) {
            // eslint-disable-next-line no-console
            console.warn(`getId failed for type '${descriptor.type}':`, err);
            continue;
          }

          if (!id) {
            continue;
          } // Skip if ID extraction failed or empty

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
