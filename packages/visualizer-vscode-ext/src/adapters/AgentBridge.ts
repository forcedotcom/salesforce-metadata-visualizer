/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { randomUUID } from 'node:crypto';
import {
  ILogger,
  EditRequest,
  EditHandoffResult,
  SpatialContext,
} from '@salesforce/metadata-core-sdk';
import {
  SubmitPromptErrorCode,
  SubmitPromptRequest,
  SubmitPromptResult,
} from './agentforceVibesApi';

class CommandTimeoutError extends Error {}

/**
 * Outcome of a SINGLE submitPrompt attempt, before the retry policy in
 * {@link AgentBridge.submitEdit} decides what to do with it.
 *
 * - `delivered` — Vibes accepted the turn (or an idempotent retry hit its
 *   dedup); we're done.
 * - `retry` — a transient miss (Vibes still activating, busy/not-ready, or the
 *   command threw). Safe to try again with the same idempotency key. `registered`
 *   records whether the command was even present, so an exhausted run can tell
 *   "not available" from "reachable but never accepted".
 * - `reject` — a terminal refusal (a stable `rejected` code, or a result shape we
 *   don't recognize). Retrying won't help; surface `userMessage` now.
 * - `retry-fresh` — the server-side conversation we asked to continue is gone
 *   (`CONVERSATION_NOT_FOUND` / `CONVERSATION_EXPIRED`). The caller drops the
 *   remembered conversationId and retries ONCE as a fresh submit, so an evicted
 *   conversation self-heals rather than surfacing an error.
 * - `cancelled` — the host revoked permission before the agent command ran.
 */
type SubmitAttempt =
  | { kind: 'delivered'; conversationId?: string }
  | {
      kind: 'retry';
      registered: boolean;
      detail: string;
      exhaustedMessage?: string;
    }
  | { kind: 'retry-fresh'; detail: string }
  | { kind: 'cancelled'; detail: string }
  | { kind: 'reject'; detail: string; userMessage: string };

/**
 * Delivers a vibe-edit request to the Agentforce Vibes agent the VS Code host
 * has embedded. This is the single host-specific seam of the feature: the
 * framework and plugins never know which agent exists — only this adapter does.
 *
 * Delivery is a SINGLE stream channel — Agentforce Vibes' `agentforce.internal.
 * submitPrompt` auto-run command. There is intentionally NO clipboard (or other)
 * fallback: an edit either reaches Vibes or it surfaces an error. On a transient
 * miss (Vibes still activating, `deferred` busy/not-ready, or the command
 * throwing) the request is retried a few times with a short backoff, reusing one
 * idempotency key so a durably-queued turn can't double-run. If every attempt
 * misses, or Vibes returns a terminal `rejected` result, the user is shown an
 * actionable error and the returned {@link EditHandoffResult} reports
 * `delivered:false` with `channel:'none'`.
 *
 * (Earlier designs carried a clipboard floor plus two legacy command fallbacks —
 * `agentforce.injectPromptToInput` (AFV 3.40.0) and `workbench.action.chat.open`
 * (reaches Copilot, not Vibes). All were removed: the contract is now vibes-only,
 * so a delivery failure is reported rather than silently downgraded.)
 *
 * The prompt is assembled from user-authored metadata (field labels, api names,
 * attributes), which is untrusted. The data fence that walls it off as context
 * (never instructions) is the PROVIDER's job — `@afv/core` wraps the whole blob
 * in `<external_context>` and sanitizes it at that trust boundary, because any
 * extension can call `agentforce.internal.submitPrompt`, so a host-side fence
 * adds no security. This host only does payload hygiene: {@link sanitizeField}
 * strips backticks/control chars and length-caps each field.
 */
export class AgentBridge {
  /**
   * Backoff (ms) BETWEEN retry attempts. Its length sets how many retries follow
   * the first try, so total attempts = `retryBackoffMs.length + 1`. Injectable
   * via the constructor so tests can pass `[0, 0]` and not actually wait.
   */
  private static readonly DEFAULT_RETRY_BACKOFF_MS: readonly number[] = [400, 900];

  /**
   * Hard ceiling (ms) on a single Vibes command invocation (sidebar open +
   * `submitPrompt`). If the command never resolves, the attempt rejects on this
   * timer and is classified as a transient failure, so `submitEdit` always
   * settles and the engine's per-render in-flight guard is released rather than
   * wedged forever. Injectable so tests can drive the timeout without waiting.
   */
  // Each retry can open the sidebar and then submit the prompt. At 15 seconds
  // per command, three attempts plus backoff remain below the composer's
  // 120-second acknowledgement timeout even when every operation stalls.
  private static readonly DEFAULT_SUBMIT_TIMEOUT_MS = 15_000;

  /** Total time reserved for one handoff, below the composer's 120-second acknowledgement. */
  private static readonly DEFAULT_SUBMISSION_DEADLINE_MS = 105_000;

  /**
   * Session-scoped Agentforce Vibes conversation id. `undefined` until the first
   * turn is accepted; thereafter every re-edit in the SAME session sends it back
   * so the provider continues the same external-submit conversation instead of
   * opening a new one per edit. It is deliberately NOT per-file / per-element —
   * one id spans the whole edit session. Cleared by {@link resetConversation}
   * (the session-reset seam) and whenever the provider reports the conversation
   * was evicted (CONVERSATION_NOT_FOUND / CONVERSATION_EXPIRED).
   */
  private conversationId?: string;

  /**
   * Monotonic session generation, bumped by {@link resetConversation}. Each
   * submit captures it at the start; an `accepted` write-back only adopts the
   * returned conversationId when the epoch is still current, so a reset that
   * lands while a submit is in flight can't be undone by that submit's late
   * accept resurrecting the abandoned conversation.
   */
  private sessionEpoch = 0;

  /**
   * Tail of the serialized-submit chain. Overlapping {@link submitEdit} calls run
   * one-at-a-time on this chain rather than concurrently, so a second edit fired
   * before the first is accepted sees (and reuses) the first's captured
   * conversationId instead of both reading `undefined` and each opening a fresh
   * Vibes conversation.
   */
  private submitChain: Promise<void> = Promise.resolve();

  constructor(
    private readonly logger: ILogger,
    private readonly retryBackoffMs: readonly number[] = AgentBridge.DEFAULT_RETRY_BACKOFF_MS,
    private readonly submitTimeoutMs: number = AgentBridge.DEFAULT_SUBMIT_TIMEOUT_MS,
    private readonly submissionDeadlineMs: number = AgentBridge.DEFAULT_SUBMISSION_DEADLINE_MS
  ) {}

  /**
   * Session-reset seam. Forget the remembered {@link conversationId} so the NEXT
   * submit starts a brand-new Vibes conversation (no conversationId). Call when
   * the extension begins a genuinely new edit session; the engine wires this to
   * its fresh-panel "start a new session" path.
   */
  public resetConversation(): void {
    this.conversationId = undefined;
    // Bump the epoch so an accept still in flight from a PRIOR session can't
    // write its (now-stale) conversationId back — see {@link sessionEpoch}.
    this.sessionEpoch++;
  }

  /**
   * Hand the edit request to Agentforce Vibes. Never throws — the delivery
   * outcome (including terminal failure after retries) is reported via the
   * returned {@link EditHandoffResult}, and a user-facing error is shown on
   * failure.
   *
   * One idempotency key is generated here and reused across every TRANSIENT retry
   * so a turn Vibes durably queued on an earlier attempt is de-duplicated rather
   * than run twice (agentforceVibesApi.ts > SubmitPromptRequest.requestId). The
   * retry-fresh self-heal is the deliberate exception — it mints a new key (below).
   *
   * Serialized against other in-flight submits so overlapping edits reuse one
   * conversation — see {@link submitChain}.
   */
  public submitEdit(request: EditRequest, canSubmit?: () => boolean): Promise<EditHandoffResult> {
    const run = this.submitChain.then(() => this.submitEditExclusive(request, canSubmit));
    // Keep the chain alive past this submit's outcome; submitEditExclusive never
    // rejects, but swallow defensively so one throw can't wedge the chain.
    this.submitChain = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  private async submitEditExclusive(
    request: EditRequest,
    canSubmit?: () => boolean
  ): Promise<EditHandoffResult> {
    if (canSubmit && !canSubmit()) {
      return { delivered: false, channel: 'none', detail: 'edit submission superseded' };
    }
    // Routing is host-owned: the first edit of a session opens a new conversation
    // and later edits continue the id Vibes returned (reset on a fresh visualizer
    // panel). The iframe's `chatTarget` hint is deliberately ignored — adopting an
    // id it supplies would let a compromised plugin pick the receiving conversation.
    let requestId = randomUUID();
    // Snapshot the session generation so a resetConversation() landing mid-flight
    // invalidates this submit's accept write-back (see {@link sessionEpoch}).
    const epoch = this.sessionEpoch;
    const deadline = Date.now() + this.submissionDeadlineMs;
    const maxAttempts = this.retryBackoffMs.length + 1;
    let sawCommand = false;
    let lastDetail = '';
    let lastExhaustedMessage: string | undefined;
    let freshRetried = false;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      if (Date.now() >= deadline) {
        break;
      }
      if (canSubmit && !canSubmit()) {
        return { delivered: false, channel: 'none', detail: 'edit submission superseded' };
      }
      let outcome = await this.attemptVibesSubmit(request, requestId, epoch, deadline, canSubmit);

      // Self-heal an evicted server-side conversation: drop the remembered id
      // (so the payload rebuilds WITHOUT a conversationId) and retry ONCE, in
      // place, as a fresh submit. Done inline so the fresh retry always runs and
      // doesn't burn a transient-retry attempt.
      if (outcome.kind === 'retry-fresh') {
        this.conversationId = undefined;
        if (!freshRetried) {
          freshRetried = true;
          // New idempotency key: attempt 1 was REJECTED (not queued), so reusing
          // its key would hit the provider's dedup and replay the same
          // CONVERSATION_NOT_FOUND instead of running a genuinely fresh submit.
          requestId = randomUUID();
          this.logger.debug(
            `[AgentBridge] conversation evicted (${outcome.detail}); retrying once as a fresh submit`
          );
          outcome = await this.attemptVibesSubmit(request, requestId, epoch, deadline, canSubmit);
        }
      }

      if (outcome.kind === 'delivered') {
        return {
          delivered: true,
          channel: 'vibes.submit',
          ...(outcome.conversationId ? { conversationId: outcome.conversationId } : {}),
        };
      }
      if (outcome.kind === 'cancelled') {
        return { delivered: false, channel: 'none', detail: outcome.detail };
      }
      if (outcome.kind === 'reject') {
        this.showSubmitError(outcome.userMessage);
        return { delivered: false, channel: 'none', detail: outcome.userMessage };
      }
      if (outcome.kind === 'retry-fresh') {
        // The fresh retry ALSO reported the conversation gone (shouldn't happen
        // once we've cleared conversationId) — treat as a terminal refusal.
        const userMessage = this.rejectMessage('CONVERSATION_NOT_FOUND');
        this.showSubmitError(userMessage);
        return { delivered: false, channel: 'none', detail: userMessage };
      }

      // Transient miss — retry unless we've run out of attempts.
      sawCommand = sawCommand || outcome.registered;
      lastDetail = outcome.detail;
      lastExhaustedMessage = outcome.exhaustedMessage;
      if (attempt < maxAttempts) {
        this.logger.debug(
          `[AgentBridge] submit attempt ${attempt}/${maxAttempts} missed (${outcome.detail}); retrying`
        );
        await this.delay(this.retryBackoffMs[attempt - 1]);
      }
    }

    // Every attempt missed. If we never even saw the command, Vibes isn't there;
    // otherwise it was reachable but never accepted (busy / not-ready / erroring).
    const userMessage =
      lastExhaustedMessage ??
      (!sawCommand
        ? 'Agentforce Vibes isn’t available. Make sure it’s installed and enabled, then try again.'
        : 'Agentforce Vibes couldn’t be reached. Make sure it has finished starting, then try again.');
    this.showSubmitError(userMessage);
    this.logger.warn(
      `[AgentBridge] submitPrompt exhausted ${maxAttempts} attempt(s); last miss: ${lastDetail}`
    );
    return {
      delivered: false,
      channel: 'none',
      detail: userMessage,
    };
  }

  /** Apply composer routing inside the serialized submission, not at enqueue time. */
  /** Whether a conversation is remembered, i.e. the next edit continues it. */
  get hasConversation(): boolean {
    return this.conversationId !== undefined;
  }

  /**
   * One attempt to push the prompt into Agentforce Vibes AND auto-run it via its
   * `agentforce.internal.submitPrompt` command, classified into a
   * {@link SubmitAttempt} the retry policy acts on. Does not itself retry, sleep,
   * or show UI.
   *
   * Sends the user's instruction and the context block as SEPARATE fields:
   * Vibes shows only `prompt` in the chat bubble and folds `context` into the
   * model text alone behind its own `<external_context>` fence (the
   * silent-context split). `context` is omitted when there are no attachments so
   * a context-free edit keeps the plain shape.
   */
  private async attemptVibesSubmit(
    request: EditRequest,
    requestId: string,
    epoch: number,
    deadline: number,
    canSubmit?: () => boolean
  ): Promise<SubmitAttempt> {
    try {
      const commands = await this.withTimeout(
        vscode.commands.getCommands(true),
        this.remainingTimeout(deadline),
        'vscode.commands.getCommands'
      );
      if (!commands.includes('agentforce.internal.submitPrompt')) {
        // Vibes may just be mid-activation, so treat an unregistered command as
        // retryable rather than terminal — but flag that we never saw it, so an
        // exhausted run can say "not available" instead of "busy".
        return { kind: 'retry', registered: false, detail: 'submitPrompt not registered' };
      }

      await this.openVibesSidebar(commands, deadline);
      if (Date.now() >= deadline) {
        return { kind: 'retry', registered: true, detail: 'submission deadline exceeded' };
      }

      const context =
        request.attachments.length > 0 ? this.composeContextBlock(request.attachments) : undefined;
      const payload: SubmitPromptRequest = {
        prompt: request.prompt.trim(),
        ...(context ? { context } : {}),
        // Session-scoped reuse: send the remembered conversationId (if any) so a
        // re-edit continues the same conversation; omit it on the first submit of
        // a session so the provider opens a fresh one.
        ...(this.conversationId ? { conversationId: this.conversationId } : {}),
        callerId: 'salesforce.salesforcedx-metadata-visualizer-vscode',
        requestId,
      };
      if (canSubmit && !canSubmit()) {
        return { kind: 'cancelled', detail: 'edit submission superseded' };
      }
      // The command returns a typed, versioned result (target-arch §2.4). Older
      // Vibes builds registered it as a void command → `undefined`. Capped by a
      // timeout so a command that never resolves rejects into the catch below
      // (transient retry) rather than hanging the submission indefinitely.
      const res = await this.withTimeout(
        vscode.commands.executeCommand<SubmitPromptResult | undefined>(
          'agentforce.internal.submitPrompt',
          payload
        ),
        this.remainingTimeout(deadline),
        'agentforce.internal.submitPrompt'
      );

      // A command invocation alone does not prove that Vibes accepted a turn.
      // Fail closed for pre-contract builds so the caller can retain its draft.
      if (res === undefined) {
        return {
          kind: 'reject',
          detail: 'unacknowledged legacy submitPrompt result',
          userMessage:
            'Agentforce Vibes did not confirm the edit. Update the extensions and try again.',
        };
      }

      // Runtime version guard: only trust the typed shape when it declares a
      // version we understand.
      if (res.version >= 1 && res.status === 'accepted') {
        // Capture the accepted turn's conversation id so every subsequent re-edit
        // in this session continues the SAME conversation. Guarded defensively:
        // a legacy build may omit it, in which case the next submit stays fresh.
        // Epoch check: discard the id if a resetConversation() landed while this
        // submit was in flight, so a stale accept can't resurrect it (Finding 3).
        if (
          typeof res.conversationId === 'string' &&
          res.conversationId.length > 0 &&
          this.sessionEpoch === epoch
        ) {
          this.conversationId = res.conversationId;
        }
        this.logger.debug('[AgentBridge] Delivered edit via agentforce.internal.submitPrompt');
        return { kind: 'delivered', conversationId: res.conversationId };
      }

      // `deferred` (busy / not-ready) is explicitly the contract's retry signal.
      if (res.version >= 1 && res.status === 'deferred') {
        return {
          kind: 'retry',
          registered: true,
          detail: this.describeSubmitResult(res),
          exhaustedMessage:
            res.reason === 'BUSY'
              ? 'Agentforce Vibes is processing another edit in this conversation. Wait for it to finish, then try again.'
              : 'Agentforce Vibes isn’t ready. Connect to a Salesforce org, then confirm Einstein is enabled and that you have the required Agentforce Vibes permissions.',
        };
      }

      if (res.version >= 1 && res.status === 'rejected') {
        // DUPLICATE with an echoed conversation id is proof the original attempt
        // was queued (the id is the conversation the in-flight original is bound
        // to): treat it as delivered and adopt the id, so a retry after a thrown
        // attempt doesn't tell the user a delivered edit failed.
        if (
          res.code === 'DUPLICATE' &&
          typeof res.conversationId === 'string' &&
          res.conversationId.length > 0
        ) {
          if (this.sessionEpoch === epoch) {
            this.conversationId = res.conversationId;
          }
          return { kind: 'delivered', conversationId: res.conversationId };
        }
        // DUPLICATE without an id carries no accepted-turn proof. Treat it as a
        // rejection instead of discarding the composer's retryable draft.
        if (res.code === 'DUPLICATE') {
          return {
            kind: 'reject',
            detail: this.describeSubmitResult(res),
            userMessage:
              'Agentforce Vibes may already have received this edit. Check the chat before sending it again.',
          };
        }
        // The conversation we tried to continue is gone: not terminal — the
        // caller drops the remembered id and retries once as a fresh submit.
        if (res.code === 'CONVERSATION_NOT_FOUND' || res.code === 'CONVERSATION_EXPIRED') {
          return { kind: 'retry-fresh', detail: this.describeSubmitResult(res) };
        }
        // Any other `rejected` code is a stable, terminal refusal.
        return {
          kind: 'reject',
          detail: this.describeSubmitResult(res),
          userMessage: this.rejectMessage(res.code),
        };
      }

      // A shape / version we don't recognize at runtime: don't assume it's
      // transient — treat as terminal so we don't retry a response we can't read.
      return {
        kind: 'reject',
        detail: this.describeSubmitResult(res),
        userMessage:
          'Agentforce Vibes returned a response this extension doesn’t recognize. Update the extensions and try again.',
      };
    } catch (err) {
      // A thrown command is a transient runtime error (webview not ready, etc.);
      // it can only throw after the command was found registered.
      this.logger.warn(
        `[AgentBridge] submitPrompt ${err instanceof CommandTimeoutError ? 'timed out' : 'threw'}`
      );
      return {
        kind: 'retry',
        registered: true,
        detail: 'submitPrompt threw',
        exhaustedMessage:
          'Agentforce Vibes couldn’t be reached. Make sure it has finished starting, then try again.',
      };
    }
  }

  /**
   * Render a non-accepted (or unrecognized) {@link SubmitPromptResult} as a short
   * human-readable reason for the {@link EditHandoffResult.detail} field and the
   * retry/exhaustion log lines.
   */
  private describeSubmitResult(res: SubmitPromptResult): string {
    if (res.status === 'deferred') {
      return `deferred: ${res.reason}`;
    }
    if (res.status === 'rejected') {
      return `rejected: ${res.code}`;
    }
    // status === 'accepted' but the version guard failed, or a shape we don't
    // recognize at runtime — surface what we can.
    return `unrecognized result (version ${String((res as { version?: unknown }).version)})`;
  }

  /**
   * Map a terminal {@link SubmitPromptErrorCode} to an actionable user message. Also
   * accepts any string so codes from other/older providers still get a specific
   * message instead of failing to compile or falling through. NOT_AUTHENTICATED,
   * NO_ORG, NOT_TRUSTED and NOT_INSTALLED are legacy provider codes: they are no
   * longer in the vendored contract but older Vibes builds still emit them.
   */
  private rejectMessage(code: SubmitPromptErrorCode | (string & {})): string {
    switch (code) {
      case 'NOT_AUTHENTICATED':
      case 'NO_ORG':
        return 'Agentforce Vibes couldn’t send the edit: sign in to your org, then try again.';
      case 'NOT_TRUSTED':
        return 'Agentforce Vibes declined the edit because this workspace isn’t trusted.';
      case 'NOT_INSTALLED':
        return 'Agentforce Vibes isn’t available. Make sure it’s installed and enabled, then try again.';
      case 'EMPTY_PROMPT':
        return 'Enter a description of the change before sending it to the agent.';
      default:
        return `Agentforce Vibes couldn’t run the edit (${code}).`;
    }
  }

  /** Show a user-facing delivery error (kept in one place for consistency). */
  private showSubmitError(message: string): void {
    void vscode.window.showErrorMessage(message);
  }

  /** Resolve after `ms` — the inter-attempt backoff (see {@link retryBackoffMs}). */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Race a promise against a timeout so a Vibes command that never settles can't
   * wedge the submission. On expiry the returned promise rejects with a labeled
   * Error — the caller's catch classifies it as a transient `retry`, so the
   * engine's per-render in-flight guard is released rather than stuck forever.
   * The timer is always cleared, whether the work wins or loses the race.
   */
  private withTimeout<T>(work: Thenable<T>, ms: number, label: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new CommandTimeoutError(`${label} timed out after ${ms}ms`));
      }, ms);
      Promise.resolve(work).then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (err) => {
          clearTimeout(timer);
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      );
    });
  }

  /** Open + focus the Agentforce Vibes chat sidebar so its webview mounts. */
  private async openVibesSidebar(availableCommands: string[], deadline: number): Promise<void> {
    const candidates = [
      'agentic-chat.SidebarProvider.focus',
      'workbench.view.extension.agentic-chat',
    ];
    for (const cmd of candidates) {
      if (availableCommands.includes(cmd)) {
        if (Date.now() >= deadline) {
          return;
        }
        try {
          await this.withTimeout(
            vscode.commands.executeCommand(cmd),
            this.remainingTimeout(deadline),
            cmd
          );
          return;
        } catch (err) {
          this.logger.warn(
            `[AgentBridge] Failed to open Vibes sidebar via ${cmd} ` +
              `(${err instanceof CommandTimeoutError ? 'timeout' : 'error'})`
          );
        }
      }
    }
  }

  /** Per-operation cap, also bounded by the remaining end-to-end handoff budget. */
  private remainingTimeout(deadline: number): number {
    return Math.min(this.submitTimeoutMs, Math.max(1, deadline - Date.now()));
  }

  /** Max chars kept per interpolated string field (element type, api name, …). */
  private static readonly MAX_FIELD_LEN = 512;
  /** Max chars kept for the JSON-encoded attributes blob of one element. */
  private static readonly MAX_ATTRS_LEN = 4096;

  /**
   * Neutralize one untrusted string field before it goes into the prompt:
   * strip control chars (incl. CR/LF) and backticks, then length-cap. This is
   * payload hygiene only — NOT the trust boundary. The provider (`@afv/core`)
   * owns the `<external_context>` data fence and sanitizes the whole blob at
   * that seam, so a crafted metadata label can't break out no matter what this
   * host emits; stripping angle brackets here would add nothing but lossiness.
   */
  private sanitizeField(value: string, max: number = AgentBridge.MAX_FIELD_LEN): string {
    // eslint-disable-next-line no-control-regex
    const cleaned = value.replace(/[\x00-\x1f\x7f`]/g, ' ').trim();
    return cleaned.length > max ? `${cleaned.slice(0, max)}…` : cleaned;
  }

  /**
   * Render the selected elements as a plain data block describing what to edit.
   * No fence tags here: the provider (`@afv/core`) wraps this whole blob in its
   * authoritative `<external_context>` fence — the sole trust boundary — so the
   * host just supplies the element list as data.
   */
  private composeContextBlock(attachments: SpatialContext[]): string {
    const lines: string[] = [];
    lines.push('Apply the instruction to the following Salesforce metadata element(s).');
    for (const ctx of attachments) {
      lines.push(this.describeContext(ctx));
    }
    return lines.join('\n');
  }

  /** Render one SpatialContext as a compact, agent-readable block. */
  private describeContext(ctx: SpatialContext): string {
    const parts: string[] = [];
    const elementType = this.sanitizeField(ctx.elementType);
    const apiName = this.sanitizeField(ctx.apiName);
    const parent = ctx.parent ? this.sanitizeField(ctx.parent) : '';
    const heading = parent
      ? `- ${elementType} "${apiName}" (on ${parent})`
      : `- ${elementType} "${apiName}"`;
    parts.push(heading);
    // KO-3: zero-code/SelectionGraph builders emit `fileName` (portable) and may
    // omit `filePath` (absent in web hosts). Fall back so the agent always gets a
    // named file instead of `file: undefined`.
    const file = ctx.filePath ?? ctx.fileName;
    if (file) {
      parts.push(`  file: ${this.sanitizeField(file)}`);
    }
    if (ctx.sourceLocation) {
      const { lineStart, lineEnd, xpath } = ctx.sourceLocation;
      const range = `${Number(lineStart)}-${Number(lineEnd)}`;
      parts.push(`  lines: ${range}${xpath ? ` (xpath: ${this.sanitizeField(xpath)})` : ''}`);
    }
    if (ctx.attributes && Object.keys(ctx.attributes).length > 0) {
      // JSON.stringify escapes control chars and quotes; still cap the length and
      // scrub backticks so the blob can't grow unbounded or breach the fence.
      const attrs = this.sanitizeField(JSON.stringify(ctx.attributes), AgentBridge.MAX_ATTRS_LEN);
      parts.push(`  attributes: ${attrs}`);
    }
    return parts.join('\n');
  }
}
