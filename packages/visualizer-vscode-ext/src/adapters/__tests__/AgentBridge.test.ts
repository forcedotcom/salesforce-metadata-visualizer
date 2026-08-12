/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { EditRequest, ILogger } from '@salesforce/metadata-core-sdk';
import { AgentBridge } from '../AgentBridge';

describe('AgentBridge', () => {
  let logger: ILogger;
  let bridge: AgentBridge;
  let request: EditRequest;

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

    bridge = new AgentBridge(logger);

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

    (vscode.env.clipboard.writeText as jest.Mock).mockResolvedValue(undefined);
    (vscode.window.showInformationMessage as jest.Mock).mockReturnValue(undefined);
  });

  describe('submitEdit — channel 1: agentforce.internal.submitPrompt', () => {
    it('delivers via vibes.submit when submitPrompt is registered', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([
        'agentforce.internal.submitPrompt',
      ]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue(undefined);

      const result = await bridge.submitEdit(request);

      expect(result.delivered).toBe(true);
      expect(result.channel).toBe('vibes.submit');
      expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
        'agentforce.internal.submitPrompt',
        expect.objectContaining({
          prompt: 'Rename this field',
          context: expect.stringContaining('<mv-context>'),
          callerId: 'salesforce.salesforcedx-metadata-visualizer-vscode',
        })
      );
    });

    it('sends the instruction and mv-context as SEPARATE fields (silent-context split)', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([
        'agentforce.internal.submitPrompt',
      ]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue(undefined);

      await bridge.submitEdit(request);

      const [, args] = (vscode.commands.executeCommand as jest.Mock).mock.calls.find(
        ([command]) => command === 'agentforce.internal.submitPrompt'
      );
      // The visible instruction must NOT carry the context — it renders as the chat bubble.
      expect(args.prompt).toBe('Rename this field');
      expect(args.prompt).not.toContain('<mv-context>');
      expect(args.prompt).not.toContain('Industry__c');
      // The context rides its own field, tag-wrapped and carrying the element.
      expect(args.context).toContain('<mv-context>');
      expect(args.context).toContain('</mv-context>');
      expect(args.context).toContain('Industry__c');
    });

    it('omits context when there are no attachments', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([
        'agentforce.internal.submitPrompt',
      ]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue(undefined);

      await bridge.submitEdit({ prompt: 'Do a thing', attachments: [] });

      const [, args] = (vscode.commands.executeCommand as jest.Mock).mock.calls.find(
        ([command]) => command === 'agentforce.internal.submitPrompt'
      );
      expect(args.prompt).toBe('Do a thing');
      expect(args).not.toHaveProperty('context');
    });

    it('does not fall through to injectPromptToInput once submitPrompt delivers', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([
        'agentforce.internal.submitPrompt',
        'agentforce.injectPromptToInput',
      ]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue(undefined);

      await bridge.submitEdit(request);

      const injectCalls = (vscode.commands.executeCommand as jest.Mock).mock.calls.filter(
        ([command]) => command === 'agentforce.injectPromptToInput'
      );
      expect(injectCalls).toHaveLength(0);
    });

    it('falls through to tryVibesInject when submitPrompt is not registered', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([
        'agentforce.injectPromptToInput',
      ]);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue(undefined);

      const result = await bridge.submitEdit(request);

      expect(result.delivered).toBe(true);
      expect(result.channel).toBe('vibes.inject');
      expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
        'agentforce.injectPromptToInput',
        expect.objectContaining({ prompt: expect.any(String) })
      );
    });

    it('falls through to tryChatOpen when neither Vibes command is registered', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue(['workbench.action.chat.open']);
      (vscode.commands.executeCommand as jest.Mock).mockResolvedValue(undefined);

      const result = await bridge.submitEdit(request);

      expect(result.delivered).toBe(true);
      expect(result.channel).toBe('chat.open');
    });

    it('falls through to the clipboard floor when no agent command is registered', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([]);

      const result = await bridge.submitEdit(request);

      expect(result.delivered).toBe(true);
      expect(result.channel).toBe('clipboard');
      expect(vscode.env.clipboard.writeText).toHaveBeenCalled();
    });

    it('falls through when submitPrompt is registered but executeCommand throws', async () => {
      (vscode.commands.getCommands as jest.Mock).mockResolvedValue([
        'agentforce.internal.submitPrompt',
      ]);
      (vscode.commands.executeCommand as jest.Mock).mockRejectedValueOnce(new Error('boom'));

      const result = await bridge.submitEdit(request);

      expect(result.delivered).toBe(true);
      expect(result.channel).toBe('clipboard');
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining('submitPrompt failed'),
        expect.anything()
      );
    });
  });
});
