/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { EditRequest, ILogger } from '@salesforce/metadata-core-sdk';
import { AgentBridge } from '../AgentBridge';

const SUBMIT = 'agentforce.internal.submitPrompt';

describe('AgentBridge', () => {
  let logger: ILogger;
  let bridge: AgentBridge;
  let request: EditRequest;

  /**
   * The submitPrompt executeCommand calls only. openVibesSidebar targets other
   * command ids that aren't registered in these tests, so it never calls
   * executeCommand — every recorded call is a submitPrompt attempt.
   */
  function submitCalls() {
    return (vscode.commands.executeCommand as jest.Mock).mock.calls.filter((c) => c[0] === SUBMIT);
  }
  function firstSubmitArgs() {
    return submitCalls()[0]?.[1];
  }
  function submitArgsAt(index: number) {
    return submitCalls()[index]?.[1];
  }
  function errorMessages() {
    return (vscode.window.showErrorMessage as jest.Mock).mock.calls.map((c) => c[0] as string);
  }

  beforeEach(() => {
    jest.clearAllMocks();

    logger = {
      debug: jest.fn(),
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      success: jest.fn(),
      log: jest.fn(),
      setLevel: jest.fn(),
      getLevel: jest.fn(),
      createChild: jest.fn(),
    } as unknown as ILogger;

    // Zero-length backoff → 3 attempts total (1 + 2 retries) with no real waiting.
    bridge = new AgentBridge(logger, [0, 0]);

    request = {
      prompt: 'Rename this field',
      attachments: [
        {
          elementType: 'field',
          apiName: 'Industry__c',
          fileName: 'Account.object-meta.xml',
        },
      ],
    };
  });

  describe('submitEdit — single Vibes channel (auto-run submitPrompt)', () => {
    it('rejects an unacknowledged legacy void result', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue(undefined);

      const result = await bridge.submitEdit(request);

      expect(result).toEqual({
        delivered: false,
        channel: 'none',
        detail: 'Agentforce Vibes did not confirm the edit. Update the extensions and try again.',
      });
      expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
        SUBMIT,
        expect.objectContaining({
          prompt: 'Rename this field',
          context: expect.stringContaining('Apply the instruction to the following'),
          callerId: 'salesforce.salesforcedx-metadata-visualizer-vscode',
          requestId: expect.any(String),
        })
      );
      // Vibes-only: never a clipboard fallback.
      expect(vscode.env.clipboard.writeText).not.toHaveBeenCalled();
    });

    it('delivers on an explicit {version:1, status:"accepted"} result', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue({
        version: 1,
        status: 'accepted',
      });

      const result = await bridge.submitEdit(request);

      expect(result).toEqual({
        delivered: true,
        channel: 'vibes.submit',
      });
      expect(vscode.window.showErrorMessage).not.toHaveBeenCalled();
    });

    it('sends the instruction and context as SEPARATE fields (silent-context split)', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue(undefined);

      await bridge.submitEdit(request);

      const args = firstSubmitArgs();
      // The visible instruction must NOT carry the context — it renders as the chat bubble.
      expect(args.prompt).toBe('Rename this field');
      expect(args.prompt).not.toContain('Industry__c');
      // The context rides its own field as plain data; the provider fences it, not the host.
      expect(args.context).toContain('Apply the instruction to the following');
      expect(args.context).toContain('Industry__c');
      expect(args.context).not.toContain('<mv-context>');
    });

    it('omits context when there are no attachments', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue(undefined);

      await bridge.submitEdit({ prompt: 'Do a thing', attachments: [] });

      const args = firstSubmitArgs();
      expect(args.prompt).toBe('Do a thing');
      expect(args).not.toHaveProperty('context');
    });
  });

  describe('submitEdit — auto-retry on transient miss, then error (no fallback)', () => {
    it('retries a transient deferred result and then succeeds', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock)
        .mockResolvedValueOnce({ version: 1, status: 'deferred', reason: 'NOT_READY' })
        .mockResolvedValueOnce({ version: 1, status: 'accepted' });

      const result = await bridge.submitEdit(request);

      expect(result).toEqual({
        delivered: true,
        channel: 'vibes.submit',
      });
      expect(submitCalls()).toHaveLength(2);
      expect(vscode.window.showErrorMessage).not.toHaveBeenCalled();
    });

    it('reuses one requestId across retries so a durably-queued turn cannot double-run', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock)
        .mockResolvedValueOnce({ version: 1, status: 'deferred', reason: 'BUSY' })
        .mockResolvedValueOnce({ version: 1, status: 'accepted' });

      await bridge.submitEdit(request);

      const calls = submitCalls();
      expect(calls).toHaveLength(2);
      expect(typeof calls[0][1].requestId).toBe('string');
      expect(calls[0][1].requestId).toEqual(calls[1][1].requestId);
    });

    it('identifies an occupied conversation after exhausting BUSY retries', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue({
        version: 1,
        status: 'deferred',
        reason: 'BUSY',
      });

      const result = await bridge.submitEdit(request);

      expect(result).toEqual({
        delivered: false,
        channel: 'none',
        detail:
          'Agentforce Vibes is processing another edit in this conversation. Wait for it to finish, then try again.',
      });
      expect(submitCalls()).toHaveLength(3); // 1 + 2 retries
      expect(errorMessages()).toEqual([result.detail]);
      expect(vscode.env.clipboard.writeText).not.toHaveBeenCalled();
    });

    it('explains that an org connection is required after persistent NOT_READY responses', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue({
        version: 1,
        status: 'deferred',
        reason: 'NOT_READY',
      });

      const result = await bridge.submitEdit(request);

      expect(result).toEqual({
        delivered: false,
        channel: 'none',
        detail:
          'Agentforce Vibes isn’t ready. Connect to a Salesforce org, then confirm Einstein is enabled and that you have the required Agentforce Vibes permissions.',
      });
      expect(submitCalls()).toHaveLength(3); // 1 + 2 retries
      expect(errorMessages()).toEqual([result.detail]);
    });

    it('retries when the command is unregistered, then errors as "not available"', async () => {
      // Vibes never registers the command across all attempts.
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([]);

      const result = await bridge.submitEdit(request);

      expect(result.delivered).toBe(false);
      expect(result.channel).toBe('none');
      expect(submitCalls()).toHaveLength(0); // executeCommand never fired for submit
      expect(errorMessages()).toHaveLength(1);
      expect(errorMessages()[0]).toMatch(/available|installed/i);
      expect(vscode.env.clipboard.writeText).not.toHaveBeenCalled();
    });

    it('retries when executeCommand throws, then errors', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      const secret = '/Users/example/private prompt\naccess-token';
      (vscode.commands.executeCommand as jest.Mock).mockRejectedValue(new Error(secret));

      const result = await bridge.submitEdit(request);

      expect(result.delivered).toBe(false);
      expect(result.channel).toBe('none');
      expect(submitCalls()).toHaveLength(3);
      expect(errorMessages()).toHaveLength(1);
      expect(errorMessages()).toEqual([
        'Agentforce Vibes couldn’t be reached. Make sure it has finished starting, then try again.',
      ]);
      expect(logger.warn).toHaveBeenCalledWith('[AgentBridge] submitPrompt threw');
      expect(logger.warn).not.toHaveBeenCalledWith(expect.stringContaining(secret));
    });

    it('settles (does not hang) when submitPrompt never resolves', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      // A command that never settles — without the timeout, submitEdit would hang
      // forever and the engine's per-render in-flight guard would never release.
      (vscode.commands.executeCommand as jest.Mock).mockImplementation(
        () => new Promise(() => undefined)
      );
      const timedBridge = new AgentBridge(logger, [0, 0], 5);

      const result = await timedBridge.submitEdit(request);

      expect(result.delivered).toBe(false);
      expect(result.channel).toBe('none');
      expect(submitCalls()).toHaveLength(3);
      expect(errorMessages()).toHaveLength(1);
      expect(logger.warn).toHaveBeenCalledWith('[AgentBridge] submitPrompt timed out');
    });

    it('stops retrying at the overall handoff deadline even when sidebar commands hang', async () => {
      jest.useFakeTimers();
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([
        SUBMIT,
        'agentic-chat.SidebarProvider.focus',
        'workbench.view.extension.agentic-chat',
      ]);
      (vscode.commands.executeCommand as jest.Mock).mockImplementation(
        () => new Promise(() => undefined)
      );
      const deadlineBridge = new AgentBridge(logger, [0, 0], 5, 12);

      const resultPromise = deadlineBridge.submitEdit(request);
      // submitEdit starts through its serialized promise chain, so let it enqueue
      // the first sidebar timeout before advancing the fake clock.
      await Promise.resolve();
      await jest.advanceTimersByTimeAsync(20);
      const result = await resultPromise;

      expect(result.delivered).toBe(false);
      expect(submitCalls()).toHaveLength(1);
      expect(vscode.commands.executeCommand).toHaveBeenCalledTimes(3);
      jest.useRealTimers();
    });
  });

  describe('submitEdit — terminal rejections are not retried', () => {
    it('does NOT retry a NOT_AUTHENTICATED rejection; shows a sign-in error', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue({
        version: 1,
        status: 'rejected',
        code: 'NOT_AUTHENTICATED',
        detail: 'log in first',
      });

      const result = await bridge.submitEdit(request);

      expect(result.delivered).toBe(false);
      expect(result.channel).toBe('none');
      expect(submitCalls()).toHaveLength(1); // terminal → no retry
      expect(errorMessages()).toHaveLength(1);
      expect(errorMessages()[0]).toMatch(/sign in/i);
      expect(vscode.env.clipboard.writeText).not.toHaveBeenCalled();
    });

    it('shows a trust-specific error for a NOT_TRUSTED rejection (no retry)', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue({
        version: 1,
        status: 'rejected',
        code: 'NOT_TRUSTED',
      });

      const result = await bridge.submitEdit(request);

      expect(result.delivered).toBe(false);
      expect(submitCalls()).toHaveLength(1);
      expect(errorMessages()[0]).toMatch(/trusted/i);
    });

    it('does not treat a first-attempt DUPLICATE rejection as delivered', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue({
        version: 1,
        status: 'rejected',
        code: 'DUPLICATE',
      });

      const result = await bridge.submitEdit(request);

      expect(result).toEqual({ delivered: false, channel: 'none', detail: expect.any(String) });
      expect(vscode.window.showErrorMessage).toHaveBeenCalled();
    });

    it('treats a DUPLICATE that echoes a conversationId as delivered and adopts the id', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue({
        version: 1,
        status: 'rejected',
        code: 'DUPLICATE',
        conversationId: 'conv-original',
      });

      const result = await bridge.submitEdit(request);

      expect(result.delivered).toBe(true);
      expect(result.conversationId).toBe('conv-original');
      expect(bridge.hasConversation).toBe(true);
      expect(errorMessages()).toHaveLength(0);
    });

    it('does NOT deliver or retry an unrecognized future-version shape (version guard)', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      // A version we don't understand yet with an unknown status must be treated
      // as terminal, not retried.
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue({
        version: 2,
        status: 'queued',
      });

      const result = await bridge.submitEdit(request);

      expect(result.delivered).toBe(false);
      expect(result.channel).toBe('none');
      expect(submitCalls()).toHaveLength(1); // terminal → no retry
      expect(errorMessages()[0]).toMatch(/recognize|update/i);
    });
  });

  describe('submitEdit — session-scoped conversationId reuse for re-edits', () => {
    it('does not send a queued edit after its render is superseded', async () => {
      const result = await bridge.submitEdit(request, () => false);

      expect(result).toEqual({
        delivered: false,
        channel: 'none',
        detail: 'edit submission superseded',
      });
      expect(submitCalls()).toHaveLength(0);
    });

    it('does not submit when authorization is revoked during command discovery', async () => {
      let enabled = true;
      (vscode.commands.getCommands as jest.Mock).mockImplementation(async () => {
        enabled = false;
        return [SUBMIT];
      });

      const result = await bridge.submitEdit(request, () => enabled);

      expect(result).toEqual({
        delivered: false,
        channel: 'none',
        detail: 'edit submission superseded',
      });
      expect(submitCalls()).toHaveLength(0);
    });

    it('sends NO conversationId on the first submit of a session (fresh conversation)', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue({
        version: 1,
        status: 'accepted',
        conversationId: 'conv-abc',
      });

      await bridge.submitEdit(request);

      expect(firstSubmitArgs()).not.toHaveProperty('conversationId');
    });

    it('reuses the accepted conversationId on the NEXT submit in the same session', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue({
        version: 1,
        status: 'accepted',
        conversationId: 'conv-abc',
      });

      // First edit: fresh. Second edit (same bridge = same session): continues it.
      await bridge.submitEdit(request);
      await bridge.submitEdit(request);

      expect(submitArgsAt(0)).not.toHaveProperty('conversationId');
      expect(submitArgsAt(1).conversationId).toBe('conv-abc');
    });

    it('keeps requestId UNIQUE per re-edit even though conversationId is reused', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue({
        version: 1,
        status: 'accepted',
        conversationId: 'conv-abc',
      });

      await bridge.submitEdit(request);
      await bridge.submitEdit(request);

      expect(submitArgsAt(1).conversationId).toBe(submitArgsAt(0).conversationId ?? 'conv-abc');
      // The idempotency key must NOT be shared across distinct re-edits.
      expect(submitArgsAt(0).requestId).not.toBe(submitArgsAt(1).requestId);
    });

    it('does NOT remember a conversationId from a legacy accepted result (no field)', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue({
        version: 1,
        status: 'accepted',
      });

      await bridge.submitEdit(request);
      await bridge.submitEdit(request);

      // Nothing to reuse — both submits stay fresh.
      expect(submitArgsAt(0)).not.toHaveProperty('conversationId');
      expect(submitArgsAt(1)).not.toHaveProperty('conversationId');
    });

    it('CONVERSATION_NOT_FOUND clears the remembered id and retries once as a FRESH submit', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock)
        // First edit establishes the conversation.
        .mockResolvedValueOnce({ version: 1, status: 'accepted', conversationId: 'conv-1' })
        // Second edit tries to continue conv-1 but it's gone…
        .mockResolvedValueOnce({ version: 1, status: 'rejected', code: 'CONVERSATION_NOT_FOUND' })
        // …so the bridge retries fresh, which the provider accepts on a new conv.
        .mockResolvedValueOnce({ version: 1, status: 'accepted', conversationId: 'conv-2' });

      await bridge.submitEdit(request);
      const result = await bridge.submitEdit(request);

      expect(result).toEqual({
        delivered: true,
        channel: 'vibes.submit',
        conversationId: 'conv-2',
      });
      // Call 1: fresh. Call 2: attempted with the stale id. Call 3: retried fresh.
      expect(submitArgsAt(1).conversationId).toBe('conv-1');
      expect(submitArgsAt(2)).not.toHaveProperty('conversationId');
      expect(vscode.window.showErrorMessage).not.toHaveBeenCalled();
    });

    it('CONVERSATION_EXPIRED self-heals the same way (clear + fresh retry)', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock)
        .mockResolvedValueOnce({ version: 1, status: 'accepted', conversationId: 'conv-1' })
        .mockResolvedValueOnce({ version: 1, status: 'rejected', code: 'CONVERSATION_EXPIRED' })
        .mockResolvedValueOnce({ version: 1, status: 'accepted', conversationId: 'conv-2' });

      await bridge.submitEdit(request);
      const result = await bridge.submitEdit(request);

      expect(result).toEqual({
        delivered: true,
        channel: 'vibes.submit',
        conversationId: 'conv-2',
      });
      expect(submitArgsAt(2)).not.toHaveProperty('conversationId');
    });

    it('after an eviction+fresh-retry, the NEW conversationId is reused going forward', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock)
        .mockResolvedValueOnce({ version: 1, status: 'accepted', conversationId: 'conv-1' })
        .mockResolvedValueOnce({ version: 1, status: 'rejected', code: 'CONVERSATION_NOT_FOUND' })
        .mockResolvedValueOnce({ version: 1, status: 'accepted', conversationId: 'conv-2' })
        .mockResolvedValueOnce({ version: 1, status: 'accepted', conversationId: 'conv-2' });

      await bridge.submitEdit(request); // conv-1
      await bridge.submitEdit(request); // conv-1 evicted → fresh → conv-2
      await bridge.submitEdit(request); // should continue conv-2

      expect(submitArgsAt(3).conversationId).toBe('conv-2');
    });

    it('resetConversation() forgets the id so the next submit starts fresh', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue({
        version: 1,
        status: 'accepted',
        conversationId: 'conv-abc',
      });

      await bridge.submitEdit(request);
      bridge.resetConversation();
      await bridge.submitEdit(request);

      // Both submits are fresh because the session was reset between them.
      expect(submitArgsAt(0)).not.toHaveProperty('conversationId');
      expect(submitArgsAt(1)).not.toHaveProperty('conversationId');
    });
  });

  describe('submitEdit — session-state races (review findings 1-3)', () => {
    // Finding 1: the fresh retry after an eviction must NOT reuse attempt 1's
    // idempotency key, or it hits the provider's dedup and replays the same
    // CONVERSATION_NOT_FOUND — so the self-heal never actually heals.
    it('mints a NEW requestId for the fresh retry after CONVERSATION_NOT_FOUND', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock)
        .mockResolvedValueOnce({ version: 1, status: 'accepted', conversationId: 'conv-1' })
        .mockResolvedValueOnce({ version: 1, status: 'rejected', code: 'CONVERSATION_NOT_FOUND' })
        .mockResolvedValueOnce({ version: 1, status: 'accepted', conversationId: 'conv-2' });

      await bridge.submitEdit(request);
      await bridge.submitEdit(request);

      // Call 1 = stale attempt, call 2 = fresh retry (same submitEdit): distinct keys.
      expect(submitArgsAt(1).requestId).not.toBe(submitArgsAt(2).requestId);
    });

    // Finding 2: two overlapping submits must not each open a fresh conversation.
    // Serialized, the second awaits the first and reuses its captured id.
    it('serializes overlapping submits so the second reuses the first conversation', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue({
        version: 1,
        status: 'accepted',
        conversationId: 'conv-abc',
      });

      // Fire BOTH before awaiting either — they overlap.
      const p1 = bridge.submitEdit(request);
      const p2 = bridge.submitEdit(request);
      await Promise.all([p1, p2]);

      expect(submitArgsAt(0)).not.toHaveProperty('conversationId');
      expect(submitArgsAt(1).conversationId).toBe('conv-abc');
    });

    // Finding 3: a resetConversation() landing WHILE a submit's accept is in
    // flight must not have that stale accept resurrect the abandoned id.
    it('does not resurrect a conversationId when a reset lands mid-accept', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([SUBMIT]);
      let resolveAccept!: (value: unknown) => void;
      let markReachedSubmit!: () => void;
      const reachedSubmit = new Promise<void>((resolve) => {
        markReachedSubmit = resolve;
      });
      (vscode.commands.executeCommand as jest.Mock)
        .mockImplementationOnce(() => {
          markReachedSubmit();
          return new Promise((resolve) => {
            resolveAccept = resolve;
          });
        })
        .mockResolvedValue({ version: 1, status: 'accepted', conversationId: 'conv-late' });

      const p1 = bridge.submitEdit(request);
      await reachedSubmit; // the first submit has captured its epoch and is awaiting the accept
      bridge.resetConversation(); // reset lands mid-flight
      resolveAccept({ version: 1, status: 'accepted', conversationId: 'conv-stale' });
      await p1;

      await bridge.submitEdit(request);
      // The stale accept was discarded by the epoch guard, so the next submit is fresh.
      expect(submitArgsAt(1)).not.toHaveProperty('conversationId');
    });
  });

  // The data fence is the PROVIDER's job: @afv/core wraps the blob in
  // <external_context> and sanitizes it at that trust boundary (see the
  // chat-message-builder break-out regression test). Any extension can call
  // agentforce.internal.submitPrompt, so a host-side fence adds no security —
  // this host does payload hygiene only and no longer strips angle brackets.
  describe('sanitizeField — payload hygiene (fence is provider-owned)', () => {
    // sanitizeField is private; exercise it directly to assert the invariant.
    const sanitize = (value: string): string =>
      (bridge as unknown as { sanitizeField: (v: string) => string }).sanitizeField(value);

    it('strips control chars and backticks', () => {
      const out = sanitize('line1\nline2\ttab`code`');
      expect(out).not.toMatch(/[\x00-\x1f\x7f`]/); // eslint-disable-line no-control-regex
    });

    it('leaves angle brackets intact — the provider fence neutralizes them, not the host', () => {
      expect(sanitize('a<b>c</mv-context>')).toBe('a<b>c</mv-context>');
    });
  });
});
