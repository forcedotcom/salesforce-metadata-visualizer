/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { useCallback, useEffect, useRef } from 'react';
import {
  isTrustedHostMessage,
  isVsCodeHost,
  sendToHost,
} from '../../../utils/HostCommunicationUtils.js';
import type { WebviewMessageTypeValue } from '../../../webviewMessageTypes.js';
import type { SelectableNode } from '../selection/selectionGraph.js';
import { handleHostCommand } from './hostCommandHandler.js';
import { isVibeEditAvailable } from './vibeEditKernel.js';
import {
  DEFAULT_VIBE_EDIT_CAPABILITY,
  VibeEditHostMessageType,
  type VibeEditSelectionSnapshot,
  type VibeEditSessionState,
} from './vibeEditTypes.js';

export interface UseVibeEditHostBridgeArgs {
  nodes: ReadonlyArray<SelectableNode>;
  sessionState: VibeEditSessionState;
  snapshot: VibeEditSelectionSnapshot | null;
  applyHostState: (sessionId: string, state: VibeEditSessionState) => void;
  /** Returns how many of `nodeIds` resolved to a node (0 = none, nothing changed). */
  restoreSelection: (sessionId: string, nodeIds: readonly string[]) => number;
}

/**
 * Per-iframe-instance id, advertised in MV_READY and optionally echoed by the
 * host on commands. It only tells instances apart, it is not a secret, so the
 * non-cryptographic fallback (no `crypto.randomUUID`) is acceptable.
 */
function newInstanceId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `mv-${Date.now()}-${Math.random()}`;
}

/**
 * iframe <-> host v2 transport. Advertises MV_READY once after boot and again
 * only when availability changes. Host commands (set edit state, snapshot,
 * restore) are handled by `handleHostCommand`; selection changes are pushed as
 * MV_SELECTION_CHANGED, which is how a host learns the committed selection.
 *
 * Trust: messages are accepted from the same senders as every other host
 * message (`isTrustedHostMessage`), so there is one trust model for the iframe.
 * Origin is not checked; trusting the embedding parent matches the existing
 * model. In a top-level context (window.parent === window) that model also
 * trusts any Window-typed source, so MV_SET_EDIT_STATE / MV_RESTORE_SELECTION
 * can come from there too. They only change selection state and are validated
 * field by field, so the impact is low, but it is wider than "the iframe parent".
 *
 * VS Code: the bridge is inert there (no MV_READY, no listener); see `enabled`.
 *
 * Claim lifetime: the host's first command claims the session for the lifetime
 * of this iframe. The host chrome and the iframe share a lifetime, so there is
 * no release message; a host that drops its chrome reloads the iframe.
 */
export function useVibeEditHostBridge(args: UseVibeEditHostBridgeArgs): void {
  const { nodes, sessionState, snapshot, applyHostState, restoreSelection } = args;
  const instanceIdRef = useRef(newInstanceId());
  const applyHostStateRef = useRef(applyHostState);
  const restoreSelectionRef = useRef(restoreSelection);
  const snapshotRef = useRef(snapshot);
  applyHostStateRef.current = applyHostState;
  restoreSelectionRef.current = restoreSelection;
  snapshotRef.current = snapshot;

  // The v2 bridge is for the iframe host (App Studio). VS Code has its own host
  // protocol and rejects unknown message types, so it never sees MV_READY and
  // never listens for MV_* commands.
  const enabled = !isVsCodeHost();

  const post = useCallback((type: string, payload: unknown, requestId?: string) => {
    // `type` is always one of VibeEditHostMessageType, whose values come from
    // WebviewMessageType, so the cast only widens the string for the shared helper.
    sendToHost({ type: type as WebviewMessageTypeValue, payload, requestId });
  }, []);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    const onMessage = (event: MessageEvent) => {
      if (!isTrustedHostMessage(event)) {
        return;
      }
      handleHostCommand(event.data, {
        instanceId: instanceIdRef.current,
        getSnapshot: () => snapshotRef.current,
        applyHostState: (sessionId, state) => applyHostStateRef.current(sessionId, state),
        restoreSelection: (sessionId, nodeIds) => restoreSelectionRef.current(sessionId, nodeIds),
        post,
      });
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [enabled, post]);

  // Re-advertise only when availability flips. `nodes` changes identity on every
  // file update, and repeating MV_READY mid-session would make a host re-claim.
  const available = isVibeEditAvailable(nodes);
  useEffect(() => {
    if (!enabled) {
      return;
    }
    post(VibeEditHostMessageType.MV_READY, {
      instanceId: instanceIdRef.current,
      protocolVersions: DEFAULT_VIBE_EDIT_CAPABILITY.protocolVersions,
      capability: DEFAULT_VIBE_EDIT_CAPABILITY,
      available,
    });
  }, [enabled, available, post]);

  // One MV_SELECTION_CHANGED per (sessionId, revision): a session-state change
  // alone (locked -> selecting) leaves the snapshot content, and so the revision,
  // unchanged and must not re-post it.
  const lastEmittedRef = useRef<{ sessionId: string; revision: number } | null>(null);
  useEffect(() => {
    if (!enabled || !snapshot || sessionState === 'inactive') {
      return;
    }
    const last = lastEmittedRef.current;
    if (last && last.sessionId === snapshot.sessionId && last.revision === snapshot.revision) {
      return;
    }
    lastEmittedRef.current = { sessionId: snapshot.sessionId, revision: snapshot.revision };
    post(VibeEditHostMessageType.MV_SELECTION_CHANGED, snapshot);
  }, [enabled, snapshot, sessionState, post]);
}
