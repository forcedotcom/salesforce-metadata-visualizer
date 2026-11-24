/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { handleHostCommand, type HostCommandDeps } from '../hostCommandHandler.js';
import { VibeEditHostMessageType, type VibeEditSelectionSnapshot } from '../vibeEditTypes.js';

const SNAP: VibeEditSelectionSnapshot = {
  sessionId: 's1',
  revision: 3,
  selectionHash: 'h',
  contexts: [],
  stableNodeIds: ['a'],
};

function setup(snapshot: VibeEditSelectionSnapshot | null = SNAP) {
  const deps = {
    instanceId: 'inst-1',
    getSnapshot: jest.fn(() => snapshot),
    applyHostState: jest.fn(),
    // Resolves every requested id by default.
    restoreSelection: jest.fn((_sessionId: string, nodeIds: readonly string[]) => nodeIds.length),
    post: jest.fn(),
  } satisfies HostCommandDeps;
  return deps;
}
const set = (payload: unknown, requestId = 'r1') => ({
  type: VibeEditHostMessageType.MV_SET_EDIT_STATE,
  payload,
  requestId,
});
const restore = (payload: unknown, requestId = 'r1') => ({
  type: VibeEditHostMessageType.MV_RESTORE_SELECTION,
  payload,
  requestId,
});
const get = (payload: unknown = {}, requestId = 'r1') => ({
  type: VibeEditHostMessageType.MV_GET_SELECTION_SNAPSHOT,
  payload,
  requestId,
});
const RESULT = VibeEditHostMessageType.MV_COMMAND_RESULT;

describe('handleHostCommand: MV_SET_EDIT_STATE', () => {
  it('applies a valid command and acks WITHOUT a snapshot, correlated by requestId', () => {
    const deps = setup();
    expect(handleHostCommand(set({ sessionId: 's1', state: 'selecting' }, 'req-9'), deps)).toBe(
      true
    );
    expect(deps.applyHostState).toHaveBeenCalledWith('s1', 'selecting');
    expect(deps.post).toHaveBeenCalledTimes(1);
    expect(deps.post).toHaveBeenCalledWith(RESULT, { ok: true }, 'req-9');
    // The ack must never read the (stale) snapshot ref.
    expect(deps.getSnapshot).not.toHaveBeenCalled();
  });

  it.each([
    ['unknown state', { sessionId: 's1', state: 'bogus' }],
    ['missing state', { sessionId: 's1' }],
    ['empty sessionId', { sessionId: '', state: 'selecting' }],
    ['numeric sessionId', { sessionId: 7, state: 'selecting' }],
    ['oversized sessionId', { sessionId: 'x'.repeat(10_000), state: 'selecting' }],
    ['no payload', undefined],
    ['non-object payload', 'selecting'],
  ])('rejects %s with ok:false and changes no state', (_name, payload) => {
    const deps = setup();
    expect(handleHostCommand(set(payload, 'req-2'), deps)).toBe(true);
    expect(deps.applyHostState).not.toHaveBeenCalled();
    expect(deps.post).toHaveBeenCalledWith(
      RESULT,
      { ok: false, error: 'Malformed set-edit-state' },
      'req-2'
    );
  });

  it('rejects a command addressed to another iframe instance', () => {
    const deps = setup();
    handleHostCommand(set({ sessionId: 's1', state: 'selecting', instanceId: 'other' }), deps);
    expect(deps.applyHostState).not.toHaveBeenCalled();
    expect(deps.post).toHaveBeenCalledWith(RESULT, { ok: false, error: 'Unknown instance' }, 'r1');
  });

  it('accepts a command echoing this instance id, and one with no instance id', () => {
    const deps = setup();
    handleHostCommand(set({ sessionId: 's1', state: 'locked', instanceId: 'inst-1' }), deps);
    handleHostCommand(set({ sessionId: 's1', state: 'inactive' }), deps);
    expect(deps.applyHostState).toHaveBeenCalledTimes(2);
  });
});

describe('handleHostCommand: MV_RESTORE_SELECTION', () => {
  it('restores valid ids and acks WITHOUT the pre-restore snapshot', () => {
    const deps = setup();
    handleHostCommand(restore({ sessionId: 's1', nodeIds: ['a', 'b'] }, 'req-5'), deps);
    expect(deps.restoreSelection).toHaveBeenCalledWith('s1', ['a', 'b']);
    expect(deps.post).toHaveBeenCalledWith(RESULT, { ok: true, restored: 2 }, 'req-5');
    expect(deps.getSnapshot).not.toHaveBeenCalled();
  });

  it('reports how many ids resolved when only some do', () => {
    const deps = setup();
    deps.restoreSelection.mockReturnValueOnce(1);
    handleHostCommand(restore({ sessionId: 's1', nodeIds: ['a', 'gone'] }, 'req-6'), deps);
    expect(deps.post).toHaveBeenCalledWith(RESULT, { ok: true, restored: 1 }, 'req-6');
  });

  it('rejects when ids were requested but none resolve', () => {
    const deps = setup();
    deps.restoreSelection.mockReturnValueOnce(0);
    handleHostCommand(restore({ sessionId: 's1', nodeIds: ['gone'] }, 'req-8'), deps);
    expect(deps.post).toHaveBeenCalledWith(
      RESULT,
      { ok: false, error: 'None of the requested nodes exist' },
      'req-8'
    );
  });

  it('accepts an empty restore (clears the selection) as ok with 0 restored', () => {
    const deps = setup();
    deps.restoreSelection.mockReturnValueOnce(0);
    handleHostCommand(restore({ sessionId: 's1', nodeIds: [] }, 'req-9'), deps);
    expect(deps.post).toHaveBeenCalledWith(RESULT, { ok: true, restored: 0 }, 'req-9');
  });

  it.each([
    ['non-string entries', { sessionId: 's1', nodeIds: ['a', 1] }],
    ['not an array', { sessionId: 's1', nodeIds: 'a' }],
    ['too many ids', { sessionId: 's1', nodeIds: new Array(101).fill('a') }],
    ['empty sessionId', { sessionId: '', nodeIds: ['a'] }],
  ])('rejects %s without restoring', (_name, payload) => {
    const deps = setup();
    handleHostCommand(restore(payload), deps);
    expect(deps.restoreSelection).not.toHaveBeenCalled();
    expect(deps.post).toHaveBeenCalledWith(RESULT, { ok: false, error: 'Malformed restore' }, 'r1');
  });
});

describe('handleHostCommand: MV_GET_SELECTION_SNAPSHOT', () => {
  it('rejects a snapshot request naming a different session', () => {
    const deps = setup();
    handleHostCommand(get({ sessionId: 'other' }, 'req-s'), deps);
    expect(deps.post).toHaveBeenCalledTimes(1);
    expect(deps.post).toHaveBeenCalledWith(
      RESULT,
      { ok: false, error: 'Unknown session' },
      'req-s'
    );
  });

  it('serves the snapshot when the named session matches', () => {
    const deps = setup();
    handleHostCommand(get({ sessionId: 's1' }, 'req-m'), deps);
    expect(deps.post).toHaveBeenNthCalledWith(
      1,
      VibeEditHostMessageType.MV_SELECTION_SNAPSHOT,
      SNAP,
      'req-m'
    );
  });

  it('sends the snapshot once, as MV_SELECTION_SNAPSHOT, and a snapshot-free ok result', () => {
    const deps = setup();
    handleHostCommand(get({}, 'req-7'), deps);
    expect(deps.post).toHaveBeenNthCalledWith(
      1,
      VibeEditHostMessageType.MV_SELECTION_SNAPSHOT,
      SNAP,
      'req-7'
    );
    expect(deps.post).toHaveBeenNthCalledWith(2, RESULT, { ok: true }, 'req-7');
    expect(deps.post).toHaveBeenCalledTimes(2);
  });

  it('reports ok:false when there is no snapshot yet', () => {
    const deps = setup(null);
    handleHostCommand(get({}, 'req-8'), deps);
    expect(deps.post).toHaveBeenCalledWith(
      RESULT,
      { ok: false, error: 'No selection snapshot' },
      'req-8'
    );
    expect(deps.post).toHaveBeenCalledTimes(1);
  });
});

describe('handleHostCommand: everything else', () => {
  it.each([
    null,
    undefined,
    'MV_SET_EDIT_STATE',
    42,
    [],
    { type: 'PLUGIN_DATA_RESPONSE' },
    { type: 5 },
  ])('ignores %p without posting', (data) => {
    const deps = setup();
    expect(handleHostCommand(data, deps)).toBe(false);
    expect(deps.post).not.toHaveBeenCalled();
    expect(deps.applyHostState).not.toHaveBeenCalled();
  });

  it('omits requestId on the reply when the host sent a non-string one', () => {
    const deps = setup();
    handleHostCommand({ ...set({ sessionId: 's1', state: 'selecting' }), requestId: 123 }, deps);
    expect(deps.post).toHaveBeenCalledWith(RESULT, { ok: true }, undefined);
  });
});
