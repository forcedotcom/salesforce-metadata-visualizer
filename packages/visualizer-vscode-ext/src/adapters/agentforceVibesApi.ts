/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Vendored copy of the Agentforce Vibes submit-prompt contract.
 *
 * These are the request/response shapes exchanged with Agentforce Vibes'
 * `agentforce.internal.submitPrompt` command (and, in future, its
 * `extension.exports` typed API). They are the accepted target-architecture
 * contract (target-architecture.md §2.4 / §2.5): a typed, versioned,
 * discriminated result so the caller can tell success from deferral from
 * rejection instead of guessing after a silent drop.
 *
 * TODO: replace with `@salesforce/agentforce-vibes-api` (file: devDependency)
 * once Vibes publishes the types-only package. Until then we vendor the
 * verbatim shapes here so the host can compile against them; a runtime version
 * handshake (`res.version >= N`) — not the compiled type — does the real work of
 * proving the installed Vibes build actually speaks this contract.
 */

/** Stable reason codes a rejected `submitPrompt` can carry. */
export type SubmitPromptErrorCode =
  | 'NOT_TRUSTED'
  | 'NOT_READY'
  | 'BUSY'
  | 'NOT_AUTHENTICATED'
  | 'NO_ORG'
  | 'NOT_INSTALLED'
  | 'EMPTY_PROMPT'
  | 'DUPLICATE'
  | 'TIMEOUT'
  // The `conversationId` the caller asked to continue no longer exists / has been
  // evicted server-side. The caller self-heals: it drops the remembered id and
  // retries once as a fresh submit (no conversationId).
  | 'CONVERSATION_NOT_FOUND'
  | 'CONVERSATION_EXPIRED'
  | 'UNKNOWN';

/**
 * Typed, versioned result of a `submitPrompt` call.
 *
 * - `accepted` — the turn was initiated (or durably queued for) the agent.
 * - `deferred` — not run right now (busy / not-ready); the caller may retry.
 * - `rejected` — refused for a stable reason (`code`).
 *
 * `version` is a runtime discriminator: the consumer must gate on it
 * (`version >= N`) before trusting any field introduced at N.
 */
export type SubmitPromptResult =
  | {
      readonly version: 1;
      readonly status: 'accepted';
      /**
       * Conversation id of the accepted turn. The caller remembers this for the
       * rest of the edit session and sends it back on subsequent submits
       * (`SubmitPromptRequest.conversationId`) so re-edits continue the SAME
       * external-submit conversation instead of starting a new one each time.
       */
      readonly conversationId: string;
    }
  | { readonly version: 1; readonly status: 'deferred'; readonly reason: 'BUSY' | 'NOT_READY' }
  | {
      readonly version: 1;
      readonly status: 'rejected';
      readonly code: SubmitPromptErrorCode;
      readonly detail?: string;
    };

/** Payload accepted by `submitPrompt`. */
export interface SubmitPromptRequest {
  /** The user's visible instruction (rendered as the chat bubble). */
  readonly prompt: string;
  /** Silent org-metadata context appended to the model text only (never shown / never persisted). */
  readonly context?: string;
  /** Advisory caller identity (un-authenticatable by design — a coordination contract, not auth). */
  readonly callerId: string;
  /** Optional idempotency key so a retry with the same key doesn't double-run (target-arch §3). */
  readonly requestId?: string;
  /**
   * Existing external-submit conversation to continue. Omitted on the first
   * submit of a session (the provider starts a fresh conversation and returns
   * its id on the `accepted` result); sent on every subsequent re-edit so the
   * provider appends the turn to the same conversation.
   */
  readonly conversationId?: string;
}

/** The typed API object Vibes' `activate()` returns via `extension.exports`. */
export interface AgentforceVibesApi {
  readonly version: 1;
  submitPrompt(req: SubmitPromptRequest): Promise<SubmitPromptResult>;
}
