/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { hashString } from '../selection/selectionGraph.js';
import type { SelectableNode } from '../selection/selectionGraph.js';
import { buildContextsFromNodes, indexNodes } from '../selection/selectionGraphEngine.js';
import type { SelectedItem } from '../selection/types.js';
import type { SpatialContext } from '../../../webviewMessageTypes.js';
import {
  type VibeEditSelectionAnchor,
  type VibeEditSelectionSnapshot,
  type VibeEditSessionState,
  VIBE_EDIT_MAX_NODE_ID_LENGTH,
  VIBE_EDIT_MAX_SELECTION_COUNT,
  VIBE_EDIT_MAX_SESSION_ID_LENGTH,
  VIBE_EDIT_SESSION_STATES,
} from './vibeEditTypes.js';

export function isVibeEditAvailable(nodes: ReadonlyArray<SelectableNode>): boolean {
  return nodes.length > 0;
}

export function hashSelection(ids: readonly string[], contexts: readonly SpatialContext[]): string {
  const identity = JSON.stringify({
    ids,
    contexts: contexts.map((ctx) => ({
      elementType: ctx.elementType,
      apiName: ctx.apiName,
      parent: ctx.parent ?? '',
      fileName: ctx.fileName ?? '',
      filePath: ctx.filePath ?? '',
    })),
  });
  return hashString(identity);
}

/** Everything in a snapshot except its `revision`. */
export type VibeEditSelectionContent = Omit<VibeEditSelectionSnapshot, 'revision'>;

/**
 * The part of a raw selection a host can act on: items whose node still exists,
 * capped at VIBE_EDIT_MAX_SELECTION_COUNT. A node can vanish while its item is
 * still selected (a file edit removed it), and `buildContextsFromNodes` drops
 * such items, so ids and contexts must be derived from the SAME resolved list or
 * they fall out of step. The host indexes chips by position and rejects a snapshot
 * whose two arrays differ in length.
 */
export function resolveSelectionItems(
  items: ReadonlyArray<SelectedItem>,
  nodes: ReadonlyArray<SelectableNode>
): SelectedItem[] {
  const byId = indexNodes(nodes);
  return items.filter((item) => byId.has(item.id)).slice(0, VIBE_EDIT_MAX_SELECTION_COUNT);
}

export function buildSelectionContent(args: {
  sessionId: string;
  items: ReadonlyArray<SelectedItem>;
  nodes: ReadonlyArray<SelectableNode>;
  fileName?: string;
  anchor?: VibeEditSelectionAnchor | null;
}): VibeEditSelectionContent {
  const resolved = resolveSelectionItems(args.items, args.nodes);
  const contexts = buildContextsFromNodes(resolved, args.nodes, args.fileName);
  const stableNodeIds = resolved.map((item) => item.id);
  return {
    sessionId: args.sessionId,
    selectionHash: hashSelection(stableNodeIds, contexts),
    contexts,
    stableNodeIds,
    ...(args.anchor ? { anchor: args.anchor } : {}),
  };
}

/**
 * Identity of a snapshot's content, INCLUDING the anchor. A snapshot gets a new
 * `revision` exactly when this key changes, so a host can order and dedupe on
 * `revision` alone: the same revision always means the same content, anchor
 * included. (`selectionHash` deliberately leaves the anchor out, so it cannot
 * serve as this key.)
 */
export function selectionRevisionKey(content: VibeEditSelectionContent): string {
  const { anchor } = content;
  return [
    content.sessionId,
    content.selectionHash,
    anchor ? `${anchor.x},${anchor.y},${anchor.width},${anchor.height}` : '',
  ].join('|');
}

export function buildSelectionSnapshot(args: {
  sessionId: string;
  revision: number;
  items: ReadonlyArray<SelectedItem>;
  nodes: ReadonlyArray<SelectableNode>;
  fileName?: string;
  anchor?: VibeEditSelectionAnchor | null;
}): VibeEditSelectionSnapshot {
  const { revision, ...contentArgs } = args;
  return { ...buildSelectionContent(contentArgs), revision };
}

/**
 * True when a v2 host has claimed the session AND the plugin runs inside that
 * host's iframe. Only then does the host own the edit chrome and the plugin
 * hides its own toggle and applies the host-chrome styling. A legacy host never
 * sends a claim, so `hostControlled` stays false and nothing changes for it.
 */
export function isHostOwningChrome(args: { hostControlled: boolean; inIframe: boolean }): boolean {
  return args.hostControlled && args.inIframe;
}

export function restoreItemsFromNodeIds(
  nodeIds: readonly string[],
  nodes: ReadonlyArray<SelectableNode>
): SelectedItem[] {
  const byId = indexNodes(nodes);
  const items: SelectedItem[] = [];
  for (const id of nodeIds) {
    const node = byId.get(id);
    if (node) {
      items.push({ type: node.type, id: node.id });
    }
  }
  return items.slice(0, VIBE_EDIT_MAX_SELECTION_COUNT);
}

/** `sessionId` of a host command: a non-empty string no longer than the cap, else null. */
export function parseSessionId(value: unknown): string | null {
  return typeof value === 'string' &&
    value.length > 0 &&
    value.length <= VIBE_EDIT_MAX_SESSION_ID_LENGTH
    ? value
    : null;
}

/** `state` of MV_SET_EDIT_STATE: one of the allowlisted session states, else null. */
export function parseSessionState(value: unknown): VibeEditSessionState | null {
  return VIBE_EDIT_SESSION_STATES.find((state) => state === value) ?? null;
}

/**
 * `nodeIds` of MV_RESTORE_SELECTION: an array of at most
 * VIBE_EDIT_MAX_SELECTION_COUNT non-empty strings, each within the length cap,
 * else null. The count and every entry are checked BEFORE any lookup, so a
 * hostile payload never reaches the node index.
 */
export function parseNodeIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > VIBE_EDIT_MAX_SELECTION_COUNT) {
    return null;
  }
  for (const id of value) {
    if (typeof id !== 'string' || id.length === 0 || id.length > VIBE_EDIT_MAX_NODE_ID_LENGTH) {
      return null;
    }
  }
  return value as string[];
}

export interface RevisionState {
  sessionId: string;
  key: string;
  revision: number;
}

export const INITIAL_REVISION_STATE: RevisionState = { sessionId: '', key: '', revision: 0 };

/**
 * The one place a snapshot `revision` is decided. It is monotonic within a
 * `sessionId` and is bumped exactly when the snapshot's content key changes
 * (selection, contexts or anchor), never on a re-render or an ending session.
 * It restarts only when the `sessionId` changes. Pure and idempotent for equal
 * inputs, so calling it again during a StrictMode double render is harmless.
 */
export function advanceRevision(
  prev: RevisionState,
  sessionId: string,
  key: string
): RevisionState {
  if (sessionId !== prev.sessionId) {
    return { sessionId, key, revision: 1 };
  }
  return key === prev.key ? prev : { sessionId, key, revision: prev.revision + 1 };
}
