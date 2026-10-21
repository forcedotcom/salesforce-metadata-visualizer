/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { ILogger, ITelemetry } from '@salesforce/metadata-core-sdk';
import { VibeEditHost } from '../VibeEditHost';

describe('VibeEditHost.handleSubmitEdit — SUBMIT_EDIT sanitization', () => {
  let logger: ILogger;
  let telemetry: ITelemetry;
  let host: VibeEditHost;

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
    telemetry = { sendEvent: jest.fn() } as unknown as ITelemetry;

    host = new VibeEditHost(logger, telemetry);

    (vscode.extensions.getExtension as jest.Mock).mockReturnValue({
      isActive: true,
      exports: {
        services: {
          WorkspaceContext: {
            getInstance: () => ({
              getConnection: async () => ({
                instanceUrl: 'https://example.my.salesforce.com',
                request: jest.fn().mockResolvedValue([]),
              }),
            }),
          },
        },
      },
    });

    // Deliver via the submitPrompt channel so the sanitized context is observable
    // as the command's `context` argument.
    (vscode.commands.getCommands as jest.Mock).mockResolvedValue([
      'agentforce.internal.submitPrompt',
    ]);
    (vscode.commands.executeCommand as jest.Mock).mockResolvedValue(undefined);
    (vscode.window.showWarningMessage as jest.Mock).mockResolvedValue('Send edit');
  });

  /** The silent context block delivered to the submitPrompt command, or '' if none. */
  function deliveredContext(): string {
    const call = (vscode.commands.executeCommand as jest.Mock).mock.calls.find(
      ([command]) => command === 'agentforce.internal.submitPrompt'
    );
    return (call?.[1]?.context as string | undefined) ?? '';
  }

  /** The visible prompt delivered to the submitPrompt command, or '' if none. */
  function deliveredPrompt(): string {
    const call = (vscode.commands.executeCommand as jest.Mock).mock.calls.find(
      ([command]) => command === 'agentforce.internal.submitPrompt'
    );
    return (call?.[1]?.prompt as string | undefined) ?? '';
  }

  it('keeps the @apiName selection mentions in the prompt, separated from the typed instruction', async () => {
    // The composer already joins the leading `@<apiName>` mentions and the
    // instruction with single spaces; the host passes the prompt through.
    await host.handleSubmitEdit({
      prompt: '@Agent Router explain this',
      attachments: [{ elementType: 'flow', apiName: 'Agent Router' }],
    });

    expect(deliveredPrompt()).toBe('@Agent Router explain this');
    // The selection also reaches the agent via the context block.
    expect(deliveredContext()).toContain('Agent Router');
  });

  it('trims surrounding whitespace and keeps @apiName text the user typed later', async () => {
    await host.handleSubmitEdit({
      prompt: '  @Account change help@Account to admin@Account  ',
      attachments: [{ elementType: 'object', apiName: 'Account' }],
    });

    expect(deliveredPrompt()).toBe('@Account change help@Account to admin@Account');
  });

  it('rejects attachments that are not selectable in the current render', async () => {
    const result = await host.handleSubmitEdit(
      {
        prompt: 'Rename this field',
        attachments: [{ elementType: 'field', apiName: 'Unrelated__c' }],
        selectionIds: ['unrelated'],
      },
      [{ id: 'industry', type: 'field', apiName: 'Industry__c' }]
    );

    expect(result).toEqual({
      delivered: false,
      channel: 'none',
      detail: 'stale or invalid edit selection',
    });
    expect(vscode.commands.executeCommand).not.toHaveBeenCalledWith(
      'agentforce.internal.submitPrompt',
      expect.anything()
    );
  });

  it('reconstructs matching attachment context from the current selection graph', async () => {
    await host.handleSubmitEdit(
      {
        prompt: 'Rename this field',
        attachments: [
          {
            elementType: 'field',
            apiName: 'Industry__c',
            filePath: '/forged.xml',
            attributes: { label: 'Forged' },
          },
        ],
        selectionIds: ['industry'],
      },
      [
        {
          id: 'industry',
          type: 'field',
          apiName: 'Industry__c',
          filePath: '/objects/Account.object-meta.xml',
          attributes: { label: 'Industry' },
        },
      ]
    );

    expect(deliveredContext()).toContain('/objects/Account.object-meta.xml');
    expect(deliveredContext()).toContain('Industry');
    expect(deliveredContext()).not.toContain('/forged.xml');
    expect(deliveredContext()).not.toContain('Forged');
  });

  it('does not submit after the current render is superseded during confirmation', async () => {
    (vscode.window.showWarningMessage as jest.Mock).mockResolvedValue('Send edit');
    const result = await host.handleSubmitEdit(
      {
        prompt: 'Rename this field',
        attachments: [{ elementType: 'field', apiName: 'Industry__c' }],
        selectionIds: ['industry'],
      },
      [{ id: 'industry', type: 'field', apiName: 'Industry__c' }],
      () => false
    );

    expect(result).toEqual({
      delivered: false,
      channel: 'none',
      detail: 'edit submission superseded',
    });
    expect(vscode.commands.executeCommand).not.toHaveBeenCalled();
  });

  it('keeps the edit out of Vibes when the default org session is expired', async () => {
    const request = jest.fn().mockRejectedValue(new Error('refresh token expired'));
    (vscode.extensions.getExtension as jest.Mock).mockReturnValue({
      isActive: true,
      exports: {
        services: {
          WorkspaceContext: {
            getInstance: () => ({
              getConnection: async () => ({
                instanceUrl: 'https://example.my.salesforce.com',
                request,
              }),
            }),
          },
        },
      },
    });

    const result = await host.handleSubmitEdit({
      prompt: 'Rename this field',
      attachments: [{ elementType: 'field', apiName: 'Industry__c' }],
    });

    expect(result).toEqual({
      delivered: false,
      channel: 'none',
      detail:
        'Your Salesforce org is not connected or its session has expired. Reconnect the org, then try again.',
    });
    expect(request).toHaveBeenCalledWith({
      method: 'GET',
      url: 'https://example.my.salesforce.com/services/data',
      body: '',
      headers: {},
    });
    expect(vscode.commands.executeCommand).not.toHaveBeenCalledWith(
      'agentforce.internal.submitPrompt',
      expect.anything()
    );
  });

  it('keeps a valid non-negative integer sourceLocation', async () => {
    await host.handleSubmitEdit({
      prompt: 'Rename this field',
      attachments: [
        {
          elementType: 'field',
          apiName: 'Industry__c',
          sourceLocation: { lineStart: 10, lineEnd: 20 },
        },
      ],
    });

    expect(deliveredContext()).toContain('lines: 10-20');
  });

  const invalidLocations: Array<[string, { lineStart: number; lineEnd: number }]> = [
    ['NaN', { lineStart: NaN, lineEnd: 20 }],
    ['Infinity', { lineStart: 0, lineEnd: Infinity }],
    ['negative', { lineStart: -1, lineEnd: 5 }],
    ['float', { lineStart: 1.5, lineEnd: 5 }],
  ];
  for (const [label, sourceLocation] of invalidLocations) {
    it(`drops a sourceLocation with ${label} values instead of rendering "lines: ..."`, async () => {
      await host.handleSubmitEdit({
        prompt: 'Rename this field',
        attachments: [{ elementType: 'field', apiName: 'Industry__c', sourceLocation }],
      });

      expect(deliveredContext()).not.toContain('lines:');
    });
  }

  it('delivers an attributes snapshot decoupled from the caller object', async () => {
    // The host stores a JSON snapshot, so a later mutation of the caller's object
    // must not change what was delivered (and must not throw on re-serialization).
    const attrs: Record<string, unknown> = { region: 'EMEA' };
    const attachment = { elementType: 'field', apiName: 'Industry__c', attributes: attrs };

    await host.handleSubmitEdit({ prompt: 'Rename this field', attachments: [attachment] });

    // Mutate the source object with a non-serializable value AFTER submit.
    attrs.circular = attrs;
    (attrs as Record<string, unknown>).big = BigInt(1);

    expect(deliveredContext()).toContain('"region":"EMEA"');
    expect(deliveredContext()).not.toContain('circular');
  });

  describe('resetConversation — session-reset seam', () => {
    const SUBMIT = 'agentforce.internal.submitPrompt';
    function submitCalls() {
      return (vscode.commands.executeCommand as jest.Mock).mock.calls.filter(
        (c) => c[0] === SUBMIT
      );
    }
    const req = { prompt: 'Rename this field', attachments: [] };

    it('is a no-op before any submit (bridge not yet created)', () => {
      expect(() => host.resetConversation()).not.toThrow();
    });

    it('reuses the conversationId across re-edits, and drops it after a reset', async () => {
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue({
        version: 1,
        status: 'accepted',
        conversationId: 'conv-xyz',
      });

      await host.handleSubmitEdit(req); // fresh
      await host.handleSubmitEdit(req); // continues conv-xyz
      host.resetConversation();
      await host.handleSubmitEdit(req); // fresh again after reset

      const calls = submitCalls();
      expect(calls[0][1]).not.toHaveProperty('conversationId');
      expect(calls[1][1].conversationId).toBe('conv-xyz');
      expect(calls[2][1]).not.toHaveProperty('conversationId');
    });

    it('ignores a conversation id supplied by the iframe chat target', async () => {
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue({
        version: 1,
        status: 'accepted',
        conversationId: 'conv-host',
      });

      await host.handleSubmitEdit({
        ...req,
        chatTarget: { kind: 'existing', id: 'conv-forged', label: 'Forged chat' },
      });
      await host.handleSubmitEdit(req);

      const calls = submitCalls();
      expect(calls[0][1]).not.toHaveProperty('conversationId');
      expect(calls[1][1].conversationId).toBe('conv-host');
    });
  });
});
