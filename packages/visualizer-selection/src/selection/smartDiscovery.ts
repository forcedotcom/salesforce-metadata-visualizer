/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type {
  SelectableElementDescriptor,
  SpatialContext,
} from './useSmartAutoMarqueeSelection.js';

/**
 * Smart attribute inference: discover selectable element types from DOM.
 *
 * Scans for common semantic data attribute patterns (data-object-id, data-field-id, etc.)
 * and automatically generates descriptors for discovered types.
 *
 * Standard patterns:
 * - data-object-id → type: 'object', getId: () => el.dataset.objectId
 * - data-field-id → type: 'field', getId: () => el.dataset.fieldId
 * - data-block-id → type: 'block', getId: () => el.dataset.blockId
 * - data-region-id → type: 'region', getId: () => el.dataset.regionId
 * - data-component-id → type: 'component', getId: () => el.dataset.componentId
 * - And any data-*-id pattern
 *
 * @param customExtractors - Optional: override default id extraction for specific types
 * @param customBuildContext - Optional: per-type plugin context builders. The
 *   discovery layer never knows a plugin's semantic context, so without this the
 *   built context is purely DOM-derived. Supplying a builder per type lets a
 *   plugin inject rich, data-backed context (e.g. a computed source file path)
 *   while still getting auto-discovery + auto-tagging for free.
 * @returns Array of inferred descriptors
 */
export function smartDiscoverElements(
  options: {
    customExtractors?: { [type: string]: (element: HTMLElement) => string };
    customBuildContext?: {
      [type: string]: (element: HTMLElement, data: unknown) => SpatialContext | null | undefined;
    };
  } = {}
): SelectableElementDescriptor[] {
  const { customExtractors = {}, customBuildContext = {} } = options;

  // Standard semantic patterns to look for, UNIONED with any type the plugin
  // declares a customBuildContext for. Declaring a builder for type X is a
  // plugin's explicit statement that `data-X-id` elements are selectable, so we
  // must emit a descriptor for X even if X isn't in the hardcoded list (e.g.
  // FlexiPage's `node`, keyed on `data-node-id`). Without this union, a plugin
  // whose only selectable type is non-standard would get no descriptors and
  // nothing would be selectable.
  const standardPatterns = Array.from(
    new Set([
      'object',
      'field',
      'block',
      'region',
      'component',
      'dataProvider',
      'page',
      'section',
      'item',
      ...Object.keys(customBuildContext),
    ])
  );

  const descriptors: SelectableElementDescriptor[] = [];
  const discovered = new Set<string>();

  // Generate descriptors for standard patterns
  for (const pattern of standardPatterns) {
    const attrName = `data-${pattern}-id`;
    const selector = `[${attrName}]`;

    // Check if override extractor exists
    const extractId =
      customExtractors[pattern] ||
      ((el: HTMLElement) => {
        const key = `${pattern}Id`;
        const value = (el.dataset as Record<string, string>)[key];
        return value || '';
      });

    descriptors.push({
      type: pattern,
      selector,
      getId: extractId,
      getLabel: (el: HTMLElement) => el.textContent?.trim() || '',
      getVariant: () => 'default',
      buildContext: customBuildContext[pattern],
    });

    discovered.add(pattern);
  }

  // Scan DOM for any other data-*-id patterns not in standard list
  if (typeof document !== 'undefined') {
    try {
      // Get all elements with data-*-id attributes
      const allElements = document.querySelectorAll('[data-id]');
      for (let i = 0; i < allElements.length; i++) {
        const el = allElements.item(i);
        // Look for data-*-id pattern

        for (const attr of (el as unknown as { attributes: Iterable<Attr> }).attributes) {
          if (attr.name.startsWith('data-') && attr.name.endsWith('-id')) {
            const type = attr.name.slice(5, -3); // Remove 'data-' and '-id'

            if (!discovered.has(type)) {
              const attrName = attr.name;
              const selector = `[${attrName}]`;

              const extractId =
                customExtractors[type] ||
                ((el: HTMLElement) => {
                  return el.getAttribute(attrName) || '';
                });

              descriptors.push({
                type,
                selector,
                getId: extractId,
                getLabel: (el: HTMLElement) => el.textContent?.trim() || '',
                getVariant: () => 'default',
                buildContext: customBuildContext[type],
              });

              discovered.add(type);
              break;
            }
          }
        }
      }
    } catch (err) {
      // Silently ignore if DOM operations fail (e.g., during SSR)
      // eslint-disable-next-line no-console
      console.warn('Smart discovery: DOM scan failed', err);
    }
  }

  return descriptors;
}
