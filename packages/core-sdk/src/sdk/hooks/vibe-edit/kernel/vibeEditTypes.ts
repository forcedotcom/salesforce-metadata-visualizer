/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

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

export const DEFAULT_VIBE_EDIT_CAPABILITY: VibeEditCapability = {
  protocolVersions: [VIBE_EDIT_PROTOCOL_VERSION],
  supportsHostControlledEntry: true,
  supportsSelectionSnapshot: true,
  supportsSelectionRestore: true,
  maxSelectionCount: VIBE_EDIT_MAX_SELECTION_COUNT,
  maxPayloadBytes: VIBE_EDIT_MAX_PAYLOAD_BYTES,
};

export const VibeEditHostMessageType = {
  MV_READY: 'MV_READY',
  MV_SET_EDIT_STATE: 'MV_SET_EDIT_STATE',
  MV_GET_SELECTION_SNAPSHOT: 'MV_GET_SELECTION_SNAPSHOT',
  MV_SELECTION_CHANGED: 'MV_SELECTION_CHANGED',
  MV_SELECTION_SNAPSHOT: 'MV_SELECTION_SNAPSHOT',
  MV_RESTORE_SELECTION: 'MV_RESTORE_SELECTION',
  MV_COMMAND_RESULT: 'MV_COMMAND_RESULT',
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
}

export interface MvRestoreSelectionPayload {
  sessionId: string;
  nodeIds: readonly string[];
}

export interface MvCommandResultPayload {
  requestId?: string;
  ok: boolean;
  error?: string;
  snapshot?: VibeEditSelectionSnapshot;
}
