/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import {
  ILogger,
  EditRequest,
  EditHandoffResult,
  SpatialContext,
} from '@salesforce/metadata-core-sdk';

/**
 * Delivers a vibe-edit request to whatever coding agent the VS Code host has
 * embedded. This is the single host-specific seam of the feature (see the
 * design doc, "Capability Abstraction + Fallback Chain"): the framework and
 * plugins never know which agent exists — only this adapter does.
 *
 * Delivery is a priority-ordered fallback chain:
 *   1. `workbench.action.chat.open` — the standard VS Code chat command. Reaches
 *      Copilot and any extension that registers a chat participant. (Agentforce
 *      Vibes is NOT a participant, so this silently misses it — hence the floor.)
 *   2. Clipboard + focus the agent sidebar — the universal floor. Copies the
 *      assembled prompt and focuses the chat view so the user pastes (Cmd/Ctrl+V)
 *      and sends. Works with every agent, zero coupling to agent internals.
 */
export class AgentBridge {
  /** Known chat-sidebar view containers, in priority order, to focus for the clipboard fallback. */
  private static readonly AGENT_VIEW_CONTAINERS = [
    'workbench.view.extension.agentic-chat', // Agentforce Vibes
    'workbench.panel.chat', // GitHub Copilot Chat
  ];

  constructor(private readonly logger: ILogger) {}

  /**
   * Hand the edit request to the embedded agent. Never throws — delivery
   * failures are reported via the returned EditHandoffResult.
   */
  public async submitEdit(request: EditRequest): Promise<EditHandoffResult> {
    const promptText = this.composePrompt(request);
    const fileUris = this.collectFileUris(request);

    // Channel 1: Agentforce Vibes' own prompt-inject command, when present.
    // `agentforce.injectPromptToInput` focuses the Vibes chat and types the
    // prompt directly into its input — a true push. It shipped in AFV 3.40.0,
    // was removed in 4.x, and a replacement contract is planned (W-22999726).
    // We feature-detect it so this is a no-op when unavailable.
    const vibesResult = await this.tryVibesInject(promptText);
    if (vibesResult.delivered) {
      return vibesResult;
    }

    // Channel 2: standard chat command (Copilot / chat participants).
    const chatResult = await this.tryChatOpen(promptText, fileUris);
    if (chatResult.delivered) {
      return chatResult;
    }

    // Channel 3 (floor): clipboard + focus the agent sidebar.
    return this.clipboardFallback(promptText);
  }

  /**
   * Channel 1: push the prompt straight into the Agentforce Vibes chat input
   * via its `agentforce.injectPromptToInput` command. Feature-detected — returns
   * delivered:false when the command isn't registered (e.g. AFV 4.x), so the
   * caller falls through to the next channel.
   */
  private async tryVibesInject(prompt: string): Promise<EditHandoffResult> {
    try {
      const commands = await vscode.commands.getCommands(true);
      if (!commands.includes('agentforce.injectPromptToInput')) {
        return { delivered: false, channel: 'none', detail: 'injectPromptToInput not registered' };
      }

      // The AFV 3.40.0 inject handler only does focusChatInput() then pushes the
      // prompt to the webview's listener set — it does NOT wait for the chat
      // webview to finish mounting. If the Vibes sidebar isn't already open, the
      // prompt is dropped (sidebar focuses but input stays empty). To make this
      // reliable we (1) open + focus the Vibes sidebar ourselves, (2) give the
      // webview time to register its input listener, then (3) inject. We retry
      // once after a longer wait to cover a cold start.
      await this.openVibesSidebar(commands);

      await this.delay(450);
      await vscode.commands.executeCommand('agentforce.injectPromptToInput', { prompt });

      // Re-inject once after a longer settle: harmless if the first took (the
      // input is simply set again to the same text), and rescues a cold start
      // where the webview wasn't listening yet on the first call.
      await this.delay(650);
      await vscode.commands.executeCommand('agentforce.injectPromptToInput', { prompt });

      this.logger.debug('[AgentBridge] Delivered edit via agentforce.injectPromptToInput');
      return { delivered: true, channel: 'vibes.inject' };
    } catch (err) {
      this.logger.warn('[AgentBridge] injectPromptToInput failed, falling through:', err);
      return { delivered: false, channel: 'none', detail: String(err) };
    }
  }

  /** Open + focus the Agentforce Vibes chat sidebar so its webview mounts. */
  private async openVibesSidebar(availableCommands: string[]): Promise<void> {
    const candidates = [
      'agentic-chat.SidebarProvider.focus',
      'workbench.view.extension.agentic-chat',
    ];
    for (const cmd of candidates) {
      if (availableCommands.includes(cmd)) {
        try {
          await vscode.commands.executeCommand(cmd);
          return;
        } catch (err) {
          this.logger.warn(`[AgentBridge] Failed to open Vibes sidebar via ${cmd}:`, err);
        }
      }
    }
  }

  /** Small awaitable delay used to let the chat webview mount before injecting. */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Compose a single prompt string from the user's instruction plus the
   * spatial context of each selected element. The agent reads this verbatim.
   */
  private composePrompt(request: EditRequest): string {
    const lines: string[] = [];
    lines.push(request.prompt.trim());
    lines.push('');
    lines.push('Apply this to the following Salesforce metadata element(s):');

    for (const ctx of request.attachments) {
      lines.push('');
      lines.push(this.describeContext(ctx));
    }

    return lines.join('\n');
  }

  /** Render one SpatialContext as a compact, agent-readable block. */
  private describeContext(ctx: SpatialContext): string {
    const parts: string[] = [];
    const heading = ctx.parent
      ? `- ${ctx.elementType} "${ctx.apiName}" (on ${ctx.parent})`
      : `- ${ctx.elementType} "${ctx.apiName}"`;
    parts.push(heading);
    // KO-3: zero-code/SelectionGraph builders emit `fileName` (portable) and may
    // omit `filePath` (absent in web hosts). Fall back so the agent always gets a
    // named file instead of `file: undefined`.
    const file = ctx.filePath ?? ctx.fileName;
    if (file) {
      parts.push(`  file: ${file}`);
    }
    if (ctx.sourceLocation) {
      const { lineStart, lineEnd, xpath } = ctx.sourceLocation;
      parts.push(`  lines: ${lineStart}-${lineEnd}${xpath ? ` (xpath: ${xpath})` : ''}`);
    }
    if (ctx.attributes && Object.keys(ctx.attributes).length > 0) {
      parts.push(`  attributes: ${JSON.stringify(ctx.attributes)}`);
    }
    return parts.join('\n');
  }

  /** Unique file paths from the request, mapped to workspace-resolved URIs. */
  private collectFileUris(request: EditRequest): vscode.Uri[] {
    const seen = new Set<string>();
    const uris: vscode.Uri[] = [];
    for (const ctx of request.attachments) {
      // KO-3: fall back to fileName when filePath is absent, so files still
      // attach for zero-code/SelectionGraph contexts (which emit fileName).
      const file = ctx.filePath ?? ctx.fileName;
      if (!file || seen.has(file)) {
        continue;
      }
      seen.add(file);
      uris.push(this.resolveUri(file));
    }
    return uris;
  }

  /** Resolve a possibly-relative metadata path against the first workspace folder. */
  private resolveUri(filePath: string): vscode.Uri {
    const folders = vscode.workspace.workspaceFolders;
    if (folders && folders.length > 0 && !filePath.startsWith('/')) {
      return vscode.Uri.joinPath(folders[0].uri, filePath);
    }
    return vscode.Uri.file(filePath);
  }

  /**
   * Channel 1: invoke the standard `workbench.action.chat.open` with the prompt
   * and attached files. If the command isn't registered (no participant-based
   * agent installed), this returns delivered:false so the caller falls through.
   */
  private async tryChatOpen(prompt: string, fileUris: vscode.Uri[]): Promise<EditHandoffResult> {
    try {
      const commands = await vscode.commands.getCommands(true);
      if (!commands.includes('workbench.action.chat.open')) {
        return { delivered: false, channel: 'none', detail: 'chat.open not registered' };
      }
      await vscode.commands.executeCommand('workbench.action.chat.open', {
        query: prompt,
        attachFiles: fileUris,
      });
      this.logger.debug('[AgentBridge] Delivered edit via workbench.action.chat.open');
      return { delivered: true, channel: 'chat.open' };
    } catch (err) {
      this.logger.warn('[AgentBridge] chat.open failed, falling back to clipboard:', err);
      return { delivered: false, channel: 'none', detail: String(err) };
    }
  }

  /**
   * Channel 2 (floor): copy the prompt to the clipboard and focus the agent's
   * chat sidebar, then tell the user to paste. Always "delivered" — the clipboard
   * write is the guaranteed step; focusing a view is best-effort.
   */
  private async clipboardFallback(prompt: string): Promise<EditHandoffResult> {
    await vscode.env.clipboard.writeText(prompt);
    await this.focusAnAgentSidebar();

    vscode.window.showInformationMessage(
      'Edit prompt copied to clipboard. Paste it into the chat (Cmd/Ctrl+V) and send.'
    );
    this.logger.debug('[AgentBridge] Delivered edit via clipboard fallback');
    return { delivered: true, channel: 'clipboard' };
  }

  /** Best-effort focus of the first available agent chat view container. */
  private async focusAnAgentSidebar(): Promise<void> {
    const available = await vscode.commands.getCommands(true);
    for (const view of AgentBridge.AGENT_VIEW_CONTAINERS) {
      if (available.includes(view)) {
        try {
          await vscode.commands.executeCommand(view);
          return;
        } catch (err) {
          this.logger.warn(`[AgentBridge] Failed to focus ${view}:`, err);
        }
      }
    }
  }
}
