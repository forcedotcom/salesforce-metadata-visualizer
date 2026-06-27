/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { SelectedItem } from './types.js';
import type {
  SelectableElementDescriptor,
  SpatialContext,
} from './useSmartAutoMarqueeSelection.js';

/**
 * Context builder: generates SpatialContext[] from selected items.
 *
 * For each selected item:
 * 1. Look up element from element map
 * 2. Find descriptor for that type
 * 3. Call descriptor.buildContext() if provided (allows custom logic)
 * 4. Otherwise, build default context:
 *    - elementType = item.type
 *    - apiName = item.id
 *    - parent = inferred from DOM hierarchy
 *    - attributes = extracted from element data attributes
 *    - filePath = from plugin data if available
 *
 * @param items - Selected items from marquee
 * @param elementMap - Map of {type::id => HTMLElement} from auto-tagging
 * @param descriptors - Element type descriptors
 * @param data - Plugin's data context (for lookups)
 * @returns Array of SpatialContext[] for submission
 */
export function buildContextsForSelection(
  items: SelectedItem[],
  elementMap: Map<string, HTMLElement>,
  descriptors: SelectableElementDescriptor[],
  data: unknown
): SpatialContext[] {
  const contexts: SpatialContext[] = [];

  for (const item of items) {
    const key = `${item.type}::${item.id}`;
    const element = elementMap.get(key);
    if (!element) {
      continue;
    }

    const descriptor = descriptors.find((d) => d.type === item.type);
    if (!descriptor) {
      continue;
    }

    let context: SpatialContext | null | undefined;

    // Try custom context builder first
    if (descriptor.buildContext) {
      try {
        context = descriptor.buildContext(element, data);
      } catch (err) {
        // eslint-disable-next-line no-console
        console.warn(`Custom buildContext failed for type '${item.type}':`, err);
        context = undefined;
      }
    }

    // Fall back to auto-generated context
    if (!context) {
      context = buildDefaultContext(element, item, data);
    }

    if (context) {
      contexts.push(context);
    }
  }

  return contexts;
}

/**
 * Build default SpatialContext from element and item.
 *
 * Extracts:
 * - elementType: item.type
 * - apiName: item.id
 * - parent: from DOM hierarchy (first ancestor with data-object-id, data-field-id, etc.)
 * - attributes: all data-* attributes from element
 * - fileName: from plugin data context (always available, portable across all hosts)
 *
 * Note: `filePath` is NOT included in the default context as not all host environments
 * (e.g., web-based IDEs) have access to the file system. Plugins that need to include
 * file paths should use custom context builders via SelectableElementDescriptor.buildContext.
 */
function buildDefaultContext(
  element: HTMLElement,
  item: SelectedItem,
  data: unknown
): SpatialContext {
  const context: SpatialContext = {
    elementType: item.type,
    apiName: item.id,
  };

  // Extract parent from DOM hierarchy
  const parent = extractParent(element);
  if (parent) {
    context.parent = parent;
  }

  // Extract attributes from element
  const attributes = extractAttributes(element);
  if (Object.keys(attributes).length > 0) {
    context.attributes = attributes;
  }

  // Try to extract fileName from plugin data (always try, should be available)
  const fileName = extractFileName(item.id, data);
  if (fileName) {
    context.fileName = fileName;
  }

  return context;
}

/**
 * Extract parent ID from DOM hierarchy.
 *
 * Walks up the DOM tree and finds the first ancestor with a semantic data attribute.
 * Returns the ID from that ancestor (e.g., parent object or field).
 */
function extractParent(element: HTMLElement): string | undefined {
  let parent = element.parentElement;

  while (parent && parent !== document.documentElement) {
    // Check for any data-*-id attribute

    for (const attr of (parent as unknown as { attributes: Iterable<Attr> }).attributes) {
      if (attr.name.startsWith('data-') && attr.name.endsWith('-id')) {
        return attr.value;
      }
    }
    parent = parent.parentElement;
  }

  return undefined;
}

/**
 * Extract data attributes from element.
 *
 * Returns all data-* attributes except data-mv-* (those are for selection framework).
 */
function extractAttributes(element: HTMLElement): Record<string, unknown> {
  const attributes: Record<string, unknown> = {};

  for (const attr of (element as unknown as { attributes: Iterable<Attr> }).attributes) {
    // Skip data-mv-* attributes (selection framework internals)
    if (attr.name.startsWith('data-mv-')) {
      continue;
    }

    // Skip semantic data attributes (data-*-id) as those are already in apiName
    if (attr.name.startsWith('data-') && attr.name.endsWith('-id')) {
      continue;
    }

    // Include other data attributes
    if (attr.name.startsWith('data-')) {
      const key = attr.name.slice(5); // Remove 'data-' prefix
      attributes[key] = attr.value;
    }
  }

  return attributes;
}

/**
 * Heuristic: try to extract fileName from plugin data.
 *
 * For example, in Schema plugin data might be structured as:
 * {
 *   objects: {
 *     'Account': {
 *       label: 'Account',
 *       fileName: 'Account.object-meta.xml',
 *       filePath: 'src/metadata/Account.ts',
 *       fields: { ... }
 *     }
 *   }
 * }
 *
 * This tries common patterns to find file name information.
 */
function extractFileName(id: string, data: unknown): string | undefined {
  if (!data || typeof data !== 'object') {
    return undefined;
  }

  // For nested IDs like 'Account::Name', try parent first
  if (id.includes('::')) {
    const [parentId] = id.split('::');

    // Look for file name in nested structure
    const dataObj = data as Record<string, unknown>;
    if (dataObj.objects && typeof dataObj.objects === 'object' && parentId in dataObj.objects) {
      const parentData = (dataObj.objects as Record<string, unknown>)[parentId];
      if (
        parentData &&
        typeof parentData === 'object' &&
        'fileName' in parentData &&
        typeof (parentData as Record<string, unknown>).fileName === 'string'
      ) {
        return (parentData as Record<string, unknown>).fileName as string;
      }
    }
  }

  const dataObj = data as Record<string, unknown>;

  // Look for file name in flat structure
  if (id in dataObj) {
    const entry = dataObj[id];
    if (
      entry &&
      typeof entry === 'object' &&
      'fileName' in entry &&
      typeof (entry as Record<string, unknown>).fileName === 'string'
    ) {
      return (entry as Record<string, unknown>).fileName as string;
    }
  }

  // Look for file name in objects collection
  if (dataObj.objects && typeof dataObj.objects === 'object' && id in dataObj.objects) {
    const entry = (dataObj.objects as Record<string, unknown>)[id];
    if (
      entry &&
      typeof entry === 'object' &&
      'fileName' in entry &&
      typeof (entry as Record<string, unknown>).fileName === 'string'
    ) {
      return (entry as Record<string, unknown>).fileName as string;
    }
  }

  // Look for file name in items collection
  if (dataObj.items && typeof dataObj.items === 'object' && id in dataObj.items) {
    const entry = (dataObj.items as Record<string, unknown>)[id];
    if (
      entry &&
      typeof entry === 'object' &&
      'fileName' in entry &&
      typeof (entry as Record<string, unknown>).fileName === 'string'
    ) {
      return (entry as Record<string, unknown>).fileName as string;
    }
  }

  return undefined;
}

/**
 * Heuristic: try to extract filePath from plugin data (optional).
 *
 * For example, in Schema plugin data might be structured as:
 * {
 *   objects: {
 *     'Account': {
 *       label: 'Account',
 *       fileName: 'Account.object-meta.xml',
 *       filePath: 'src/metadata/Account.ts',
 *       fields: { ... }
 *     }
 *   }
 * }
 *
 * This tries common patterns to find file path information.
 * Returns undefined if not available (e.g., web-based IDEs may not have file paths).
 */
function extractFilePath(id: string, data: unknown): string | undefined {
  if (!data || typeof data !== 'object') {
    return undefined;
  }

  // For nested IDs like 'Account::Name', try parent first
  if (id.includes('::')) {
    const [parentId] = id.split('::');

    // Look for file path in nested structure
    const dataObj = data as Record<string, unknown>;
    if (dataObj.objects && typeof dataObj.objects === 'object' && parentId in dataObj.objects) {
      const parentData = (dataObj.objects as Record<string, unknown>)[parentId];
      if (
        parentData &&
        typeof parentData === 'object' &&
        'filePath' in parentData &&
        typeof (parentData as Record<string, unknown>).filePath === 'string'
      ) {
        return (parentData as Record<string, unknown>).filePath as string;
      }
    }
  }

  const dataObj = data as Record<string, unknown>;

  // Look for file path in flat structure
  if (id in dataObj) {
    const entry = dataObj[id];
    if (
      entry &&
      typeof entry === 'object' &&
      'filePath' in entry &&
      typeof (entry as Record<string, unknown>).filePath === 'string'
    ) {
      return (entry as Record<string, unknown>).filePath as string;
    }
  }

  // Look for file path in objects collection
  if (dataObj.objects && typeof dataObj.objects === 'object' && id in dataObj.objects) {
    const entry = (dataObj.objects as Record<string, unknown>)[id];
    if (
      entry &&
      typeof entry === 'object' &&
      'filePath' in entry &&
      typeof (entry as Record<string, unknown>).filePath === 'string'
    ) {
      return (entry as Record<string, unknown>).filePath as string;
    }
  }

  // Look for file path in items collection
  if (dataObj.items && typeof dataObj.items === 'object' && id in dataObj.items) {
    const entry = (dataObj.items as Record<string, unknown>)[id];
    if (
      entry &&
      typeof entry === 'object' &&
      'filePath' in entry &&
      typeof (entry as Record<string, unknown>).filePath === 'string'
    ) {
      return (entry as Record<string, unknown>).filePath as string;
    }
  }

  return undefined;
}
