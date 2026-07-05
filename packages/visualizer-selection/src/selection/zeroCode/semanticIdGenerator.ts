/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Zero-code selection — semantic id generator.
 *
 * Produces a STABLE id for a selectable element. Auto-discovery needs a
 * `${type}::${id}` key per element, but some renderers don't emit a usable
 * stable id: FlexiPage tree rows, for instance, historically carried ids built
 * from `Math.random()`, which change every render and so can't key selection or
 * survive a re-tag. This module gives such elements a deterministic id derived
 * from their structural DOM path, so the same element yields the same id across
 * re-renders (as long as its position is stable).
 *
 * Fallback chain (first that yields a non-empty value wins):
 *   1. explicit id passed by the caller (e.g. descriptor.getId result)
 *   2. the element's existing `data-mv-id` attribute
 *   3. a deterministic path-hash: `auto_<hash8>`
 *
 * The hash is a synchronous 32-bit string hash (FNV-1a style) rendered as 8 hex
 * chars — no Web Crypto / Node crypto dependency, so it runs anywhere the engine
 * is bundled (iframe included) without async or polyfills.
 */

import { ID_ATTR } from '../types.js';

/** How an id was resolved (diagnostic). */
export type IdSource = 'explicit' | 'inferred' | 'generated';

/** Result of resolving an element's id. */
export interface ResolvedId {
  id: string;
  source: IdSource;
}

/**
 * Deterministic 32-bit FNV-1a hash of a string, rendered as zero-padded 8-char
 * hex. Stable across runs and environments; adequate for DOM-path identity
 * (collision space ~4.3e9, and collisions are additionally guarded by type +
 * first-wins at the map layer).
 */
export function hashString(input: string): string {
  let hash = 0x811c9dc5; // FNV offset basis
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    // FNV prime multiply via shifts; >>> 0 keeps it an unsigned 32-bit int.
    hash = (hash + ((hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24))) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Compute a structural path for `element`: the chain of `tag:childIndex` from
 * the document root down to the element. Two elements at the same tree position
 * produce the same path (and thus the same generated id); moving an element
 * changes its path. Resilient to missing parents (detached nodes).
 */
export function inspectPath(element: HTMLElement): string {
  const segments: string[] = [];
  let node: HTMLElement | null = element;
  while (node && node.parentElement) {
    const parent: HTMLElement = node.parentElement;
    // Index among siblings of the same tag — stable and cheap.
    let index = 0;
    for (let i = 0; i < parent.children.length; i++) {
      const sibling = parent.children.item(i);
      if (sibling === node) {
        break;
      }
      if (sibling && sibling.tagName === node.tagName) {
        index++;
      }
    }
    segments.push(`${node.tagName.toLowerCase()}:${index}`);
    node = parent;
  }
  // Root-first order reads naturally and keeps sibling subtrees distinct.
  return segments.reverse().join('/');
}

/**
 * Resolve a stable id for `element`, following the fallback chain. `explicitId`
 * is whatever the caller already extracted (descriptor.getId); pass undefined/
 * empty to fall through.
 */
export function generateId(element: HTMLElement, explicitId?: string): ResolvedId {
  if (explicitId) {
    return { id: explicitId, source: 'explicit' };
  }
  const existing = element.getAttribute(ID_ATTR);
  if (existing) {
    return { id: existing, source: 'inferred' };
  }
  return { id: `auto_${hashString(inspectPath(element))}`, source: 'generated' };
}

/** A collision: two or more distinct elements resolved to the same id. */
export interface IdCollision {
  id: string;
  count: number;
}

/**
 * Detect ids claimed by more than one element (after resolution). The map layer
 * resolves collisions first-wins; this reports them for diagnostics/telemetry.
 */
export function detectCollisions(
  entries: ReadonlyArray<{ element: HTMLElement; id: string }>
): IdCollision[] {
  const counts = new Map<string, number>();
  for (const { id } of entries) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const collisions: IdCollision[] = [];
  for (const [id, count] of counts) {
    if (count > 1) {
      collisions.push({ id, count });
    }
  }
  return collisions;
}
