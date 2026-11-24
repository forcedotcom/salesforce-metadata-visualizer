/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { parseNodeIds, parseSessionId, parseSessionState } from './vibeEditKernel.js';
import {
  VibeEditHostMessageType,
  type MvCommandResultPayload,
  type VibeEditSelectionSnapshot,
  type VibeEditSessionState,
} from './vibeEditTypes.js';

export interface HostCommandDeps {
  /** This iframe's id, advertised in MV_READY. A command naming another id is rejected. */
  instanceId: string;
  getSnapshot: () => VibeEditSelectionSnapshot | null;
  applyHostState: (sessionId: string, state: VibeEditSessionState) => void;
  /** Returns how many of `nodeIds` resolved to a node; 0 for a non-empty request means nothing changed. */
  restoreSelection: (sessionId: string, nodeIds: readonly string[]) => number;
  post: (type: string, payload: unknown, requestId?: string) => void;
}

interface HostEnvelope {
  type?: unknown;
  payload?: unknown;
  requestId?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Handle one ALREADY-TRUSTED host message (the caller checks the sender). Every
 * command is validated field by field and answered with an MV_COMMAND_RESULT
 * carrying the envelope's `requestId`; a rejected command changes no state.
 *
 * Acks never carry a snapshot: set-edit-state and restore only queue React state
 * updates, so the selection is not committed yet. The new selection reaches the
 * host through MV_SELECTION_CHANGED once it commits.
 *
 * @returns true when `data` was a vibe-edit command (accepted or rejected).
 */
export function handleHostCommand(data: unknown, deps: HostCommandDeps): boolean {
  if (!isRecord(data)) {
    return false;
  }
  const msg = data as HostEnvelope;
  const requestId = typeof msg.requestId === 'string' ? msg.requestId : undefined;
  const result = (payload: MvCommandResultPayload): void =>
    deps.post(VibeEditHostMessageType.MV_COMMAND_RESULT, payload, requestId);
  const reject = (error: string): true => {
    result({ ok: false, error });
    return true;
  };
  const payload = isRecord(msg.payload) ? msg.payload : null;
  const wrongInstance =
    payload !== null && payload.instanceId !== undefined && payload.instanceId !== deps.instanceId;

  switch (msg.type) {
    case VibeEditHostMessageType.MV_SET_EDIT_STATE: {
      const sessionId = parseSessionId(payload?.sessionId);
      const state = parseSessionState(payload?.state);
      if (!payload || !sessionId || !state) {
        return reject('Malformed set-edit-state');
      }
      if (wrongInstance) {
        return reject('Unknown instance');
      }
      deps.applyHostState(sessionId, state);
      result({ ok: true });
      return true;
    }
    case VibeEditHostMessageType.MV_GET_SELECTION_SNAPSHOT: {
      if (wrongInstance) {
        return reject('Unknown instance');
      }
      const current = deps.getSnapshot();
      if (!current) {
        return reject('No selection snapshot');
      }
      // A host that names a session only gets that session's snapshot.
      if (payload?.sessionId !== undefined && payload.sessionId !== current.sessionId) {
        return reject('Unknown session');
      }
      // The snapshot rides MV_SELECTION_SNAPSHOT; MV_COMMAND_RESULT only confirms
      // the request, so a host correlating on requestId gets both from one send.
      deps.post(VibeEditHostMessageType.MV_SELECTION_SNAPSHOT, current, requestId);
      result({ ok: true });
      return true;
    }
    case VibeEditHostMessageType.MV_RESTORE_SELECTION: {
      const sessionId = parseSessionId(payload?.sessionId);
      const nodeIds = parseNodeIds(payload?.nodeIds);
      if (!payload || !sessionId || !nodeIds) {
        return reject('Malformed restore');
      }
      if (wrongInstance) {
        return reject('Unknown instance');
      }
      const restored = deps.restoreSelection(sessionId, nodeIds);
      if (nodeIds.length > 0 && restored === 0) {
        return reject('None of the requested nodes exist');
      }
      result({ ok: true, restored });
      return true;
    }
    default:
      return false;
  }
}
