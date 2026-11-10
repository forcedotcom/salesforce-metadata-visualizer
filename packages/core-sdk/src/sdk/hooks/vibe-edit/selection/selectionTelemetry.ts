/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Pure decisions behind the vibe-edit telemetry. `useVibeEdit` is thin wiring
 * around these, so the rules are testable in core-sdk's node-env jest project
 * (no DOM, no testing-library).
 *
 * Only element TYPES ever leave this module. Ids, api names, paths and prompt
 * text never reach the telemetry buffer.
 */

import { toElementTypeBucket } from '../../../utils/telemetry/telemetryEvents.js';
import type { TelemetryBuffer } from '../../../utils/telemetry/telemetryBuffer.js';
import { itemKey } from './selectionGeometry.js';
import type { SelectedItem } from './types.js';

/** Element types of the items that joined and left the selection. */
export interface SelectionDiff {
  added: string[];
  removed: string[];
}

/** `type::id` -> element type for the current selection (the next diff's baseline). */
export function selectionTypeMap(items: readonly SelectedItem[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const item of items) {
    map.set(itemKey(item), item.type);
  }
  return map;
}

/**
 * What changed between the previous selection (`type::id` -> type) and the next
 * one. A marquee replace shows up as removes of the old items plus adds of the
 * new ones; duplicate keys in `next` count once.
 */
export function diffSelection(
  prev: ReadonlyMap<string, string>,
  next: readonly SelectedItem[]
): SelectionDiff {
  const nextMap = selectionTypeMap(next);
  const added: string[] = [];
  const removed: string[] = [];
  for (const [key, type] of nextMap) {
    if (!prev.has(key)) {
      added.push(type);
    }
  }
  for (const [key, type] of prev) {
    if (!nextMap.has(key)) {
      removed.push(type);
    }
  }
  return { added, removed };
}

/**
 * A prompt counts as abandoned when the user had either picked elements or typed
 * something. Whether select mode ended in a submit is not decided here: the hook
 * never asks while a submit is in flight and exits through `recordSubmittedExit`
 * after one, so this only sees draft state.
 */
export function shouldReportAbandon(state: { attachmentCount: number; hadText: boolean }): boolean {
  return state.attachmentCount > 0 || state.hadText;
}

/** Buffer one `vibeEdit.selection` count per changed element, bucketed by type. */
export function recordSelectionDiff(
  buffer: Pick<TelemetryBuffer, 'add'>,
  diff: SelectionDiff
): void {
  for (const type of diff.added) {
    buffer.add('vibeEdit.selection', { action: 'add', elementType: toElementTypeBucket(type) });
  }
  for (const type of diff.removed) {
    buffer.add('vibeEdit.selection', { action: 'remove', elementType: toElementTypeBucket(type) });
  }
}
