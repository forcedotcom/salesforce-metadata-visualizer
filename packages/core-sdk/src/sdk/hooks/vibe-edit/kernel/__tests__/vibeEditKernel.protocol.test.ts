/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import {
  INITIAL_REVISION_STATE,
  advanceRevision,
  buildSelectionContent,
  isHostOwningChrome,
  parseNodeIds,
  parseSessionId,
  parseSessionState,
  resolveSelectionItems,
  selectionRevisionKey,
} from '../vibeEditKernel.js';
import {
  VIBE_EDIT_MAX_NODE_ID_LENGTH,
  VIBE_EDIT_MAX_SELECTION_COUNT,
  VIBE_EDIT_MAX_SESSION_ID_LENGTH,
  VibeEditHostMessageType,
} from '../vibeEditTypes.js';
import { WebviewMessageType } from '../../../../webviewMessageTypes.js';
import type { SelectableNode } from '../../selection/selectionGraph.js';

describe('parseSessionState', () => {
  it.each(['inactive', 'selecting', 'locked'])('accepts %s', (state) => {
    expect(parseSessionState(state)).toBe(state);
  });

  it.each(['active', '', 'SELECTING', 1, null, undefined, {}, ['selecting']])(
    'rejects %p',
    (state) => {
      expect(parseSessionState(state)).toBeNull();
    }
  );
});

describe('parseSessionId', () => {
  it('accepts a non-empty string within the cap', () => {
    expect(parseSessionId('s1')).toBe('s1');
    expect(parseSessionId('x'.repeat(VIBE_EDIT_MAX_SESSION_ID_LENGTH))).not.toBeNull();
  });

  it('rejects empty, oversized and non-string ids', () => {
    expect(parseSessionId('')).toBeNull();
    expect(parseSessionId('x'.repeat(VIBE_EDIT_MAX_SESSION_ID_LENGTH + 1))).toBeNull();
    expect(parseSessionId(42)).toBeNull();
    expect(parseSessionId(undefined)).toBeNull();
  });
});

describe('parseNodeIds', () => {
  it('accepts an array of strings, including an empty one', () => {
    expect(parseNodeIds(['a', 'b'])).toEqual(['a', 'b']);
    expect(parseNodeIds([])).toEqual([]);
  });

  it('rejects non-arrays and non-string or empty entries', () => {
    expect(parseNodeIds('a')).toBeNull();
    expect(parseNodeIds(null)).toBeNull();
    expect(parseNodeIds(['a', 1])).toBeNull();
    expect(parseNodeIds(['a', {}])).toBeNull();
    expect(parseNodeIds(['a', ''])).toBeNull();
  });

  it('rejects more than the selection cap, and over-long ids', () => {
    const ok = Array.from({ length: VIBE_EDIT_MAX_SELECTION_COUNT }, (_, i) => `n${i}`);
    expect(parseNodeIds(ok)).toHaveLength(VIBE_EDIT_MAX_SELECTION_COUNT);
    expect(parseNodeIds([...ok, 'extra'])).toBeNull();
    expect(parseNodeIds(['x'.repeat(VIBE_EDIT_MAX_NODE_ID_LENGTH + 1)])).toBeNull();
  });

  it('checks the count before touching entries (a huge array of junk is cheap to reject)', () => {
    const hostile = new Array(1_000_000).fill({});
    expect(parseNodeIds(hostile)).toBeNull();
  });
});

describe('VibeEditHostMessageType', () => {
  it('is read from WebviewMessageType, so the two lists cannot drift', () => {
    for (const [key, value] of Object.entries(VibeEditHostMessageType)) {
      expect(WebviewMessageType[key as keyof typeof WebviewMessageType]).toBe(value);
    }
    const mv = Object.keys(WebviewMessageType).filter((k) => k.startsWith('MV_'));
    expect(Object.keys(VibeEditHostMessageType).sort()).toEqual(mv.sort());
  });
});

describe('advanceRevision', () => {
  it('starts at 1 for the first snapshot of a session', () => {
    expect(advanceRevision(INITIAL_REVISION_STATE, 's1', 'k1').revision).toBe(1);
  });

  it('bumps only when the content key changes', () => {
    const a = advanceRevision(INITIAL_REVISION_STATE, 's1', 'k1');
    const same = advanceRevision(a, 's1', 'k1');
    expect(same).toBe(a);
    expect(advanceRevision(a, 's1', 'k2').revision).toBe(2);
  });

  it('never resets within a sessionId, even when the content returns to an earlier key', () => {
    let state = advanceRevision(INITIAL_REVISION_STATE, 's1', 'empty');
    state = advanceRevision(state, 's1', 'one');
    state = advanceRevision(state, 's1', 'empty');
    expect(state.revision).toBe(3);
  });

  it('restarts only when the sessionId changes', () => {
    const a = advanceRevision(advanceRevision(INITIAL_REVISION_STATE, 's1', 'k1'), 's1', 'k2');
    expect(advanceRevision(a, 's2', 'k2').revision).toBe(1);
  });
});

describe('selectionRevisionKey', () => {
  const NODES: SelectableNode[] = [
    { id: 'o', type: 'object', apiName: 'Account', attributes: { label: 'Account' } },
  ];
  const content = (anchor?: { x: number; y: number; width: number; height: number }) =>
    buildSelectionContent({
      sessionId: 's1',
      items: [{ type: 'object', id: 'o' }],
      nodes: NODES,
      anchor,
    });

  it('changes when only the anchor changes (selectionHash alone would not)', () => {
    const a = content({ x: 0, y: 0, width: 1, height: 1 });
    const b = content({ x: 9, y: 9, width: 1, height: 1 });
    expect(a.selectionHash).toBe(b.selectionHash);
    expect(selectionRevisionKey(a)).not.toBe(selectionRevisionKey(b));
  });

  it('is stable for identical content', () => {
    const anchor = { x: 1, y: 2, width: 3, height: 4 };
    expect(selectionRevisionKey(content(anchor))).toBe(
      selectionRevisionKey(content({ ...anchor }))
    );
  });
});

describe('buildSelectionContent: ids and contexts stay in step', () => {
  const node = (id: string): SelectableNode => ({
    id,
    type: 'object',
    apiName: id,
    attributes: { label: id },
  });

  it('drops a selected item whose node no longer exists from BOTH arrays', () => {
    const content = buildSelectionContent({
      sessionId: 's1',
      items: [
        { type: 'object', id: 'a' },
        { type: 'object', id: 'gone' },
        { type: 'object', id: 'b' },
      ],
      nodes: [node('a'), node('b')],
    });
    expect(content.stableNodeIds).toEqual(['a', 'b']);
    expect(content.contexts).toHaveLength(content.stableNodeIds.length);
  });

  it('caps both arrays at the shared selection limit', () => {
    const ids = Array.from({ length: VIBE_EDIT_MAX_SELECTION_COUNT + 20 }, (_, i) => `n${i}`);
    const content = buildSelectionContent({
      sessionId: 's1',
      items: ids.map((id) => ({ type: 'object' as const, id })),
      nodes: ids.map(node),
    });
    expect(content.stableNodeIds).toHaveLength(VIBE_EDIT_MAX_SELECTION_COUNT);
    expect(content.contexts).toHaveLength(VIBE_EDIT_MAX_SELECTION_COUNT);
  });

  it('resolveSelectionItems keeps order and only resolvable items', () => {
    expect(
      resolveSelectionItems(
        [
          { type: 'object', id: 'b' },
          { type: 'object', id: 'x' },
          { type: 'object', id: 'a' },
        ],
        [node('a'), node('b')]
      )
    ).toEqual([
      { type: 'object', id: 'b' },
      { type: 'object', id: 'a' },
    ]);
  });
});

describe('isHostOwningChrome', () => {
  it('is true only when a host claimed the session AND we are in an iframe', () => {
    expect(isHostOwningChrome({ hostControlled: true, inIframe: true })).toBe(true);
    expect(isHostOwningChrome({ hostControlled: false, inIframe: true })).toBe(false);
    expect(isHostOwningChrome({ hostControlled: true, inIframe: false })).toBe(false);
  });
});
