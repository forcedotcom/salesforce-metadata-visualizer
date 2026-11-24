/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { WebviewMessageType } from '../../../webviewMessageTypes.js';
import type { SpatialContext } from '../../../webviewMessageTypes.js';

export type VibeEditSessionState = 'inactive' | 'selecting' | 'locked';

export interface VibeEditCapability {
  protocolVersions: readonly number[];
  supportsHostControlledEntry: boolean;
  supportsSelectionSnapshot: boolean;
  supportsSelectionRestore: boolean;
  maxSelectionCount: number;
  maxPayloadBytes: number;
}

/** Viewport-relative box (iframe coordinates) of the first selected element. */
export interface VibeEditSelectionAnchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface VibeEditSelectionSnapshot {
  sessionId: string;
  revision: number;
  selectionHash: string;
  contexts: readonly SpatialContext[];
  stableNodeIds: readonly string[];
  /**
   * Where the first selected element sits in the iframe viewport, so the host
   * can place its composer beside it. Optional and NOT part of selectionHash.
   */
  anchor?: VibeEditSelectionAnchor;
}

export const VIBE_EDIT_PROTOCOL_VERSION = 2;
export const VIBE_EDIT_MAX_SELECTION_COUNT = 100;
export const VIBE_EDIT_MAX_PAYLOAD_BYTES = 256_000;
/**
 * Per-field caps on host commands. Together with VIBE_EDIT_MAX_SELECTION_COUNT
 * they bound any accepted command to well under VIBE_EDIT_MAX_PAYLOAD_BYTES
 * (100 ids x 512 chars + 128 chars is about 51 KB), so the advertised payload
 * cap holds by construction, without serializing the payload to measure it.
 */
export const VIBE_EDIT_MAX_SESSION_ID_LENGTH = 128;
export const VIBE_EDIT_MAX_NODE_ID_LENGTH = 512;

export const VIBE_EDIT_SESSION_STATES: readonly VibeEditSessionState[] = [
  'inactive',
  'selecting',
  'locked',
];

export const DEFAULT_VIBE_EDIT_CAPABILITY: VibeEditCapability = {
  protocolVersions: [VIBE_EDIT_PROTOCOL_VERSION],
  supportsHostControlledEntry: true,
  supportsSelectionSnapshot: true,
  supportsSelectionRestore: true,
  maxSelectionCount: VIBE_EDIT_MAX_SELECTION_COUNT,
  maxPayloadBytes: VIBE_EDIT_MAX_PAYLOAD_BYTES,
};

/**
 * The v2 host-protocol message types. Every value is read from
 * `WebviewMessageType`, the single source of truth, so the two lists cannot
 * drift and the strings need no cast to be sent.
 */
export const VibeEditHostMessageType = {
  MV_READY: WebviewMessageType.MV_READY,
  MV_SET_EDIT_STATE: WebviewMessageType.MV_SET_EDIT_STATE,
  MV_GET_SELECTION_SNAPSHOT: WebviewMessageType.MV_GET_SELECTION_SNAPSHOT,
  MV_SELECTION_CHANGED: WebviewMessageType.MV_SELECTION_CHANGED,
  MV_SELECTION_SNAPSHOT: WebviewMessageType.MV_SELECTION_SNAPSHOT,
  MV_RESTORE_SELECTION: WebviewMessageType.MV_RESTORE_SELECTION,
  MV_COMMAND_RESULT: WebviewMessageType.MV_COMMAND_RESULT,
} as const;

export type VibeEditHostMessageTypeValue =
  (typeof VibeEditHostMessageType)[keyof typeof VibeEditHostMessageType];

export interface MvReadyPayload {
  instanceId: string;
  protocolVersions: readonly number[];
  capability: VibeEditCapability;
  available: boolean;
}

export interface MvSetEditStatePayload {
  sessionId: string;
  state: VibeEditSessionState;
  /** Echo of MV_READY's `instanceId`; a command naming another instance is rejected. */
  instanceId?: string;
}

export interface MvRestoreSelectionPayload {
  sessionId: string;
  nodeIds: readonly string[];
  /** Echo of MV_READY's `instanceId`; a command naming another instance is rejected. */
  instanceId?: string;
}

export interface MvGetSelectionSnapshotPayload {
  sessionId?: string;
  /** Echo of MV_READY's `instanceId`; a command naming another instance is rejected. */
  instanceId?: string;
}

/**
 * Acknowledgement of a host command, correlated by the envelope `requestId`.
 * It says only whether the command was accepted. It never carries a snapshot:
 * MV_SET_EDIT_STATE and MV_RESTORE_SELECTION queue React state updates, so the
 * selection is not committed when the ack is sent. Hosts learn the selection
 * from MV_SELECTION_CHANGED (pushed after each commit) or from
 * MV_SELECTION_SNAPSHOT (the reply to MV_GET_SELECTION_SNAPSHOT).
 */
export interface MvCommandResultPayload {
  ok: boolean;
  error?: string;
  /**
   * MV_RESTORE_SELECTION only: how many of the requested `nodeIds` resolved to a
   * node. Fewer than requested means some ids no longer exist (for example a file
   * edit removed them). When none of a non-empty request resolve, `ok` is false
   * and the current selection is left untouched.
   */
  restored?: number;
}
