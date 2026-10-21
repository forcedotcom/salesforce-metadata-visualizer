/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Vendored copy of the Agentforce Vibes submit-prompt contract.
 *
 * Mirrors `@salesforce/agentforce-vibes-api` (Vibes repo, `packages/agentforce-vibes-api`,
 * `src/index.ts`) — the types-only contract for the `agentforce.internal.submitPrompt`
 * VS Code command. We vendor it on purpose instead of depending on the package: the
 * transport is a plain command (JSON in, JSON out), so nothing from that package is
 * needed at runtime, and the package is not published. Keep these shapes in sync with
 * the Vibes copy by hand (last synced with Vibes PR #3000, `agentforce.internal.submitPrompt`
 * contract version 1); because nothing links the two at compile time, the runtime
 * handshake (`res.version >= N`) — not the compiled type — is what proves the installed
 * Vibes build speaks this contract.
 *
 * Contract notes (from the Vibes spec):
 * - `purpose:"external"` inside the provider is the sole trust gate; `callerId` is
 *   attribution/telemetry only and grants nothing.
 * - `context` is silent and non-persisted: folded into the model message only.
 * - `requestId` is the caller-minted idempotency key.
 * - Evolution is additive: a field introduced at version N is only trustworthy once
 *   `res.version >= N`.
 */

/** Why a submit was rejected. Transient back-pressure is a `deferred` outcome, not a rejection. */
export type SubmitPromptErrorCode =
  | 'EMPTY_PROMPT'
  | 'DUPLICATE'
  | 'CONVERSATION_NOT_FOUND'
  | 'CONVERSATION_EXPIRED'
  | 'UNKNOWN';

/**
 * Typed, versioned result of a `submitPrompt` call.
 *
 * - `accepted` — the turn was initiated (or durably queued for) the agent.
 * - `deferred` — not run right now (busy / not-ready); the caller may retry.
 * - `rejected` — refused for a stable reason (`code`).
 */
export type SubmitPromptResult =
  | {
      readonly version: 1;
      readonly status: 'accepted';
      /** Conversation id of the accepted turn; send it back to continue the same chat. */
      readonly conversationId: string;
    }
  | { readonly version: 1; readonly status: 'deferred'; readonly reason: 'BUSY' | 'NOT_READY' }
  | {
      readonly version: 1;
      readonly status: 'rejected';
      readonly code: SubmitPromptErrorCode;
      readonly detail?: string;
      /** Echoed only on `DUPLICATE`: the conversation the in-flight original is bound to. */
      readonly conversationId?: string;
    };

/** A request to start a Vibes turn, optionally continuing a dedicated external-submit conversation. */
export interface SubmitPromptRequest {
  /** The instruction shown in the chat bubble and sent to the model. */
  readonly prompt: string;
  /** Caller's extension id, for telemetry/attribution only. */
  readonly callerId?: string;
  /** Caller-minted idempotency and stream-correlation key for this turn. */
  readonly requestId: string;
  /** Silent spatial/org context folded into the model message only; never shown, never persisted. */
  readonly context?: string;
  /** Existing dedicated external-submit conversation to continue; omitted creates a fresh one. */
  readonly conversationId?: string;
}
