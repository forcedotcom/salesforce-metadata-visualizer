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
  VIBE_EDIT_MAX_SELECTION_COUNT,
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

export function buildSelectionSnapshot(args: {
  sessionId: string;
  revision: number;
  items: ReadonlyArray<SelectedItem>;
  nodes: ReadonlyArray<SelectableNode>;
  fileName?: string;
  anchor?: VibeEditSelectionAnchor | null;
}): VibeEditSelectionSnapshot {
  const contexts = buildContextsFromNodes(args.items, args.nodes, args.fileName);
  const stableNodeIds = args.items.map((item) => item.id);
  return {
    sessionId: args.sessionId,
    revision: args.revision,
    selectionHash: hashSelection(stableNodeIds, contexts),
    contexts,
    stableNodeIds,
    ...(args.anchor ? { anchor: args.anchor } : {}),
  };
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

export function nextSessionState(
  current: VibeEditSessionState,
  next: VibeEditSessionState
): VibeEditSessionState {
  return next;
}
