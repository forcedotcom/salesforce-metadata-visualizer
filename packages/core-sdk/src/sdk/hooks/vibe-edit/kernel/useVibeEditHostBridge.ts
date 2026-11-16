/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { useCallback, useEffect, useRef } from 'react';
import { sendToHost } from '../../../utils/HostCommunicationUtils.js';
import type { SelectableNode } from '../selection/selectionGraph.js';
import type { MarqueeSelectionApi } from '../selection/useMarqueeSelection.js';
import { isVibeEditAvailable } from './vibeEditKernel.js';
import {
  DEFAULT_VIBE_EDIT_CAPABILITY,
  VibeEditHostMessageType,
  type MvCommandResultPayload,
  type MvRestoreSelectionPayload,
  type MvSetEditStatePayload,
  type VibeEditSelectionSnapshot,
  type VibeEditSessionState,
} from './vibeEditTypes.js';

export interface UseVibeEditHostBridgeArgs {
  nodes: ReadonlyArray<SelectableNode>;
  selectMode: boolean;
  sessionState: VibeEditSessionState;
  sessionId: string;
  snapshot: VibeEditSelectionSnapshot | null;
  applyHostState: (sessionId: string, state: VibeEditSessionState) => void;
  restoreSelection: (sessionId: string, nodeIds: readonly string[]) => void;
  marquee: MarqueeSelectionApi;
}

function newInstanceId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `mv-${Date.now()}-${Math.random()}`;
}

function isTrustedParentMessage(event: MessageEvent): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return event.source === window.parent;
}

/**
 * iframe ↔ host v2 transport. Advertises MV_READY after boot and whenever
 * availability or the current snapshot revision changes. Host commands enter
 * selecting / locked / inactive and request or restore an immutable snapshot.
 */
export function useVibeEditHostBridge(args: UseVibeEditHostBridgeArgs): void {
  const {
    nodes,
    selectMode,
    sessionState,
    sessionId,
    snapshot,
    applyHostState,
    restoreSelection,
  } = args;
  const instanceIdRef = useRef(newInstanceId());
  const applyHostStateRef = useRef(applyHostState);
  const restoreSelectionRef = useRef(restoreSelection);
  const snapshotRef = useRef(snapshot);
  applyHostStateRef.current = applyHostState;
  restoreSelectionRef.current = restoreSelection;
  snapshotRef.current = snapshot;

  const post = useCallback((type: string, payload: unknown, requestId?: string) => {
    sendToHost({ type: type as never, payload, requestId });
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!isTrustedParentMessage(event) || !event.data || typeof event.data !== 'object') {
        return;
      }
      const msg = event.data as { type?: string; payload?: unknown; requestId?: string };
      if (msg.type === VibeEditHostMessageType.MV_SET_EDIT_STATE) {
        const payload = msg.payload as MvSetEditStatePayload | undefined;
        if (!payload?.sessionId || !payload.state) {
          const result: MvCommandResultPayload = { ok: false, error: 'Malformed set-edit-state' };
          post(VibeEditHostMessageType.MV_COMMAND_RESULT, result, msg.requestId);
          return;
        }
        applyHostStateRef.current(payload.sessionId, payload.state);
        post(
          VibeEditHostMessageType.MV_COMMAND_RESULT,
          { ok: true, snapshot: snapshotRef.current ?? undefined } satisfies MvCommandResultPayload,
          msg.requestId
        );
        return;
      }
      if (msg.type === VibeEditHostMessageType.MV_GET_SELECTION_SNAPSHOT) {
        const current = snapshotRef.current;
        if (!current) {
          post(
            VibeEditHostMessageType.MV_COMMAND_RESULT,
            { ok: false, error: 'No selection snapshot' } satisfies MvCommandResultPayload,
            msg.requestId
          );
          return;
        }
        post(VibeEditHostMessageType.MV_SELECTION_SNAPSHOT, current, msg.requestId);
        post(
          VibeEditHostMessageType.MV_COMMAND_RESULT,
          { ok: true, snapshot: current } satisfies MvCommandResultPayload,
          msg.requestId
        );
        return;
      }
      if (msg.type === VibeEditHostMessageType.MV_RESTORE_SELECTION) {
        const payload = msg.payload as MvRestoreSelectionPayload | undefined;
        if (!payload?.sessionId || !Array.isArray(payload.nodeIds)) {
          post(
            VibeEditHostMessageType.MV_COMMAND_RESULT,
            { ok: false, error: 'Malformed restore' } satisfies MvCommandResultPayload,
            msg.requestId
          );
          return;
        }
        restoreSelectionRef.current(payload.sessionId, payload.nodeIds);
        post(
          VibeEditHostMessageType.MV_COMMAND_RESULT,
          { ok: true, snapshot: snapshotRef.current ?? undefined } satisfies MvCommandResultPayload,
          msg.requestId
        );
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [post]);

  useEffect(() => {
    post(VibeEditHostMessageType.MV_READY, {
      instanceId: instanceIdRef.current,
      protocolVersions: DEFAULT_VIBE_EDIT_CAPABILITY.protocolVersions,
      capability: DEFAULT_VIBE_EDIT_CAPABILITY,
      available: isVibeEditAvailable(nodes),
    });
  }, [nodes, post]);

  useEffect(() => {
    if (!snapshot || sessionState === 'inactive') {
      return;
    }
    post(VibeEditHostMessageType.MV_SELECTION_CHANGED, snapshot);
  }, [snapshot, sessionState, post]);

  void selectMode;
}
