/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * SelectionGraph engine (C1) — the GENERIC tagger + inverter that replaces the
 * per-plugin `buildContext`/descriptor resolvers.
 *
 * Given the plugin's `SelectableNode[]` (emitted by its parser) and the plugin
 * rendering each selectable element with `data-mv-id={node.id}`, this module:
 *   1. TAGS: finds every `[data-mv-id]` element whose id is a known node and
 *      stamps the `data-mv-selectable` + `data-mv-type` hit-test contract onto it
 *      (kept live across re-renders via a childList/subtree MutationObserver).
 *   2. INVERTS: turns a marquee/click SelectedItem into a SpatialContext by a
 *      single `Map.get(id)` over the node list — no plugin callback, no shape
 *      traversal. Because DOM id === graph id (the plugin rendered node.id), the
 *      inversion is a pure lookup; this is what dissolves FlexiPage's B3 wall.
 *
 * The engine never inspects the plugin's opaque parsed data — only the flat,
 * uniform node array. All per-plugin knowledge was paid once, in the parser's
 * getSelectableNodes() projection.
 */

import { SELECTABLE_ATTR, TYPE_ATTR, ID_ATTR, type SelectedItem } from './types.js';
import type { SpatialContext } from '../../../webviewMessageTypes.js';
import type { SelectableNode } from './selectionGraph.js';

/** Build the `id -> node` lookup the inverter uses. First-wins on duplicate ids. */
export function indexNodes(nodes: ReadonlyArray<SelectableNode>): Map<string, SelectableNode> {
  const byId = new Map<string, SelectableNode>();
  for (const n of nodes) {
    if (n.id && !byId.has(n.id)) {
      byId.set(n.id, n);
    }
  }
  return byId;
}

/**
 * Stamp the hit-test contract (`data-mv-selectable`, `data-mv-type`) onto every
 * live `[data-mv-id]` element whose id is a known node. `data-mv-id` is already
 * present (the plugin rendered it) — we only add the two attributes the marquee
 * hit-test needs, and record which elements we tagged so teardown can undo it.
 */
function tagKnownElements(
  byId: Map<string, SelectableNode>,
  tagged: Map<string, HTMLElement>
): void {
  if (typeof document === 'undefined') {
    return;
  }
  const next = new Map<string, HTMLElement>();
  const els = document.querySelectorAll(`[${ID_ATTR}]`);
  for (let i = 0; i < els.length; i++) {
    const el = els.item(i) as HTMLElement;
    const id = el.getAttribute(ID_ATTR) ?? '';
    const node = byId.get(id);
    if (!node) {
      continue; // an id we don't have a node for — leave it alone
    }
    el.setAttribute(SELECTABLE_ATTR, '');
    el.setAttribute(TYPE_ATTR, node.type);
    next.set(id, el);
  }
  // Untag elements that are no longer present/known so stale ids can't hit-test.
  for (const [id, el] of tagged) {
    if (next.get(id) !== el) {
      el.removeAttribute(SELECTABLE_ATTR);
      el.removeAttribute(TYPE_ATTR);
    }
  }
  tagged.clear();
  next.forEach((el, id) => tagged.set(id, el));
}

/** Remove the tags this engine applied (leaves the plugin's own data-mv-id intact). */
function clearTags(tagged: Map<string, HTMLElement>): void {
  for (const el of tagged.values()) {
    el.removeAttribute(SELECTABLE_ATTR);
    el.removeAttribute(TYPE_ATTR);
  }
  tagged.clear();
}

/**
 * Keep the hit-test contract live across the plugin's DOM churn via a
 * MutationObserver on childList+subtree ONLY (never attributes — that would
 * observe our own setAttribute and loop).
 *
 * @param nodes   the SelectableNode[] for the current data
 * @param tagged  caller-owned map of {id -> tagged element}, kept in sync
 * @returns cleanup that disconnects the observer and removes the added tags
 */
export function tagSelectionGraphLive(
  nodes: ReadonlyArray<SelectableNode>,
  tagged: Map<string, HTMLElement>
): () => void {
  const byId = indexNodes(nodes);
  const retag = (): void => tagKnownElements(byId, tagged);

  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
    retag();
    return () => clearTags(tagged);
  }

  retag();
  const observer = new MutationObserver(() => retag());
  observer.observe(document.documentElement, { childList: true, subtree: true });

  return () => {
    observer.disconnect();
    clearTags(tagged);
  };
}

/**
 * Project a SelectableNode to the canonical SpatialContext the host/agent
 * consumes. Pure, generic — no plugin knowledge. `parent` is resolved to the
 * parent node's apiName (human-readable) when the parent is known.
 *
 * `fileName` is the file-level name (from the plugin data context) used as the
 * fallback so `SpatialContext.fileName` — documented as always-available — is
 * populated even for nodes that carry no `filePath` (e.g. flexipage
 * region/component nodes, where `sfdxPath` returns undefined). When a node DOES
 * carry a `filePath`, its basename takes precedence so a decomposed field points
 * at its own `.field-meta.xml` rather than the parent object file.
 */
export function nodeToSpatialContext(
  node: SelectableNode,
  byId: Map<string, SelectableNode>,
  fileName?: string
): SpatialContext {
  const parentApiName = node.parentId ? byId.get(node.parentId)?.apiName : undefined;
  const ctx: SpatialContext = {
    elementType: node.type,
    apiName: node.apiName,
  };
  if (parentApiName) {
    ctx.parent = parentApiName;
  }
  if (node.attributes && Object.keys(node.attributes).length > 0) {
    ctx.attributes = node.attributes;
  }
  if (node.filePath) {
    // Nodes carry the SFDX path (via sfdxPath). Surface it as filePath; the
    // host's KO-3 fix also falls back to fileName when a host lacks fs paths.
    ctx.filePath = node.filePath;
  }
  // fileName (always-available contract): the node's own file basename when it
  // has a path, otherwise the file-level fallback. Only omitted when neither is
  // known (a node with no path and no file-level name supplied).
  const nodeFileName = node.filePath ? node.filePath.split('/').pop() : undefined;
  const resolvedFileName = nodeFileName || fileName;
  if (resolvedFileName) {
    ctx.fileName = resolvedFileName;
  }
  return ctx;
}

/**
 * The generic inverter: SelectedItem[] (from the marquee/click) -> SpatialContext[]
 * by pure `Map.get(id)` over the node list. Selection carries the node id in
 * `item.id` (the DOM's data-mv-id === node.id), so no plugin resolver runs.
 * Unknown ids are skipped.
 *
 * `fileName` is the file-level fallback (the current file's basename, from the
 * plugin data context) stamped onto every context that has no more-specific
 * per-node file path — see {@link nodeToSpatialContext}.
 */
export function buildContextsFromNodes(
  items: ReadonlyArray<SelectedItem>,
  nodes: ReadonlyArray<SelectableNode>,
  fileName?: string
): SpatialContext[] {
  const byId = indexNodes(nodes);
  const contexts: SpatialContext[] = [];
  for (const item of items) {
    const node = byId.get(item.id);
    if (node) {
      contexts.push(nodeToSpatialContext(node, byId, fileName));
    }
  }
  return contexts;
}
