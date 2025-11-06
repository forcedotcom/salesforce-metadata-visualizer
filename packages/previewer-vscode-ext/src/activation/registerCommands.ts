/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { VSCodePreviewEngine } from '../preview/VSCodePreviewEngine';

/**
 * Register VSCode commands for previewer extension
 */
export function registerCommands(
  context: vscode.ExtensionContext,
  engine: VSCodePreviewEngine
): void {
  // Show preview command
  const showPreviewCommand = vscode.commands.registerCommand(
    'salesforce-previewer.showPreview',
    async (uri?: vscode.Uri) => {
      const targetUri = uri || vscode.window.activeTextEditor?.document.uri;
      if (!targetUri) {
        vscode.window.showErrorMessage('No file selected for preview');
        return;
      }

      try {
        await engine.createPreview(targetUri);
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        vscode.window.showErrorMessage(`Failed to show preview: ${errorMsg}`);
      }
    }
  );

  // Refresh preview command
  const refreshPreviewCommand = vscode.commands.registerCommand(
    'salesforce-previewer.refreshPreview',
    async () => {
      const activeEditor = vscode.window.activeTextEditor;
      if (!activeEditor) {
        vscode.window.showWarningMessage('No active editor');
        return;
      }

      try {
        await engine.refreshPreview(activeEditor.document.uri);
        vscode.window.showInformationMessage('Preview refreshed');
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        vscode.window.showErrorMessage(`Failed to refresh preview: ${errorMsg}`);
      }
    }
  );

  // Close preview command
  const closePreviewCommand = vscode.commands.registerCommand(
    'salesforce-previewer.closePreview',
    async () => {
      const activeEditor = vscode.window.activeTextEditor;
      if (!activeEditor) {
        vscode.window.showWarningMessage('No active editor');
        return;
      }

      engine.closePreview(activeEditor.document.uri);
      vscode.window.showInformationMessage('Preview closed');
    }
  );

  // Start server command
  const startServerCommand = vscode.commands.registerCommand(
    'salesforce-previewer.startServer',
    async () => {
      const runtimes = engine.getAllRuntimeServers();
      if (runtimes.length === 0) {
        vscode.window.showErrorMessage('No runtime servers available');
        return;
      }

      // If only one runtime, start it directly
      if (runtimes.length === 1) {
        const runtimeId = runtimes[0].runtimeId;
        try {
          await engine.stopServer(runtimeId); // Stop first if running
          // Note: Server will be auto-started when creating preview
          vscode.window.showInformationMessage(
            `Server for ${runtimeId} will start when previewing a component`
          );
        } catch (error) {
          const errorMsg = error instanceof Error ? error.message : String(error);
          vscode.window.showErrorMessage(`Failed to start server: ${errorMsg}`);
        }
        return;
      }

      // Multiple runtimes - show quick pick
      const selected = await vscode.window.showQuickPick(
        runtimes.map((r) => ({
          label: r.runtimeId,
          description: r.info ? `Running on port ${r.info.port}` : 'Not started',
          runtimeId: r.runtimeId,
        })),
        { placeHolder: 'Select runtime server to start' }
      );

      if (!selected) {
        return;
      }

      try {
        await engine.stopServer(selected.runtimeId);
        vscode.window.showInformationMessage(
          `Server for ${selected.runtimeId} will start when previewing a component`
        );
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        vscode.window.showErrorMessage(`Failed to start server: ${errorMsg}`);
      }
    }
  );

  // Stop server command
  const stopServerCommand = vscode.commands.registerCommand(
    'salesforce-previewer.stopServer',
    async () => {
      const runtimes = engine.getAllRuntimeServers();
      if (runtimes.length === 0) {
        vscode.window.showErrorMessage('No runtime servers available');
        return;
      }

      // If only one runtime, stop it directly
      if (runtimes.length === 1) {
        const runtimeId = runtimes[0].runtimeId;
        try {
          await engine.stopServer(runtimeId);
          vscode.window.showInformationMessage(`Server ${runtimeId} stopped`);
        } catch (error) {
          const errorMsg = error instanceof Error ? error.message : String(error);
          vscode.window.showErrorMessage(`Failed to stop server: ${errorMsg}`);
        }
        return;
      }

      // Multiple runtimes - show quick pick
      const selected = await vscode.window.showQuickPick(
        runtimes.map((r) => ({
          label: r.runtimeId,
          description: r.info ? `Running on port ${r.info.port}` : 'Not started',
          runtimeId: r.runtimeId,
        })),
        { placeHolder: 'Select runtime server to stop' }
      );

      if (!selected) {
        return;
      }

      try {
        await engine.stopServer(selected.runtimeId);
        vscode.window.showInformationMessage(`Server ${selected.runtimeId} stopped`);
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        vscode.window.showErrorMessage(`Failed to stop server: ${errorMsg}`);
      }
    }
  );

  // Restart server command
  const restartServerCommand = vscode.commands.registerCommand(
    'salesforce-previewer.restartServer',
    async () => {
      const runtimes = engine.getAllRuntimeServers();
      if (runtimes.length === 0) {
        vscode.window.showErrorMessage('No runtime servers available');
        return;
      }

      // If only one runtime, restart it directly
      if (runtimes.length === 1) {
        const runtimeId = runtimes[0].runtimeId;
        try {
          await engine.stopServer(runtimeId);
          vscode.window.showInformationMessage(
            `Server ${runtimeId} stopped. It will restart when previewing a component.`
          );
        } catch (error) {
          const errorMsg = error instanceof Error ? error.message : String(error);
          vscode.window.showErrorMessage(`Failed to restart server: ${errorMsg}`);
        }
        return;
      }

      // Multiple runtimes - show quick pick
      const selected = await vscode.window.showQuickPick(
        runtimes.map((r) => ({
          label: r.runtimeId,
          description: r.info ? `Running on port ${r.info.port}` : 'Not started',
          runtimeId: r.runtimeId,
        })),
        { placeHolder: 'Select runtime server to restart' }
      );

      if (!selected) {
        return;
      }

      try {
        await engine.stopServer(selected.runtimeId);
        vscode.window.showInformationMessage(
          `Server ${selected.runtimeId} stopped. It will restart when previewing a component.`
        );
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        vscode.window.showErrorMessage(`Failed to restart server: ${errorMsg}`);
      }
    }
  );

  // Server status command
  const serverStatusCommand = vscode.commands.registerCommand(
    'salesforce-previewer.serverStatus',
    async () => {
      const runtimes = engine.getAllRuntimeServers();
      if (runtimes.length === 0) {
        vscode.window.showInformationMessage('No runtime servers available');
        return;
      }

      const statusMessages = runtimes.map((r) => {
        const status = r.info ? `✅ Running on port ${r.info.port}` : '❌ Not started';
        return `${r.runtimeId}: ${status}`;
      });

      vscode.window.showInformationMessage(`Server Status:\n${statusMessages.join('\n')}`);
    }
  );

  /**
   * Helper function to properly reload the active file
   * Handles both text editors (Pro Code) and custom editors (Easy Mode)
   *
   * Process:
   * 1. Get URI from active editor or tab
   * 2. Close all open editors/webviews
   * 3. Reopen with mode-specific editor type and layout
   * 4. For Pro Code: Explicitly trigger side panel preview
   */
  /**
   * Reload active file - follows visualizer pattern exactly
   */
  async function reloadActiveFile(): Promise<void> {
    // Get URI from either text editor (Pro Code) or custom editor tab (Easy Mode)
    let uri: vscode.Uri | undefined;

    const activeEditor = vscode.window.activeTextEditor;
    if (activeEditor) {
      uri = activeEditor.document.uri;
    } else {
      // Check active tab for custom editor
      const activeTab = vscode.window.tabGroups.activeTabGroup.activeTab;
      if (activeTab && activeTab.input && (activeTab.input as any).uri) {
        uri = (activeTab.input as any).uri as vscode.Uri;
      }
    }

    if (!uri) {
      return;
    }

    // Get current mode setting
    const config = vscode.workspace.getConfiguration('salesforce-previewer');
    const mode = config.get<string>('mode', 'proCode');

    // Determine editor type and layout based on mode
    const viewType = mode === 'easyMode' ? 'salesforce.previewEditor' : 'default';
    const viewColumn =
      mode === 'easyMode'
        ? vscode.ViewColumn.Active // Easy Mode: Full-screen custom editor
        : vscode.ViewColumn.One; // Pro Code: Text editor in column 1

    // Close any existing webview panels and editors
    engine.closeAllPreviews();
    await vscode.commands.executeCommand('workbench.action.closeActiveEditor');

    // Wait for cleanup to complete
    await new Promise((resolve) => setTimeout(resolve, 150));

    // Reopen the file with mode-specific editor
    await vscode.commands.executeCommand('vscode.openWith', uri, viewType, viewColumn);

    // Pro Code mode: Explicitly trigger side panel preview
    if (mode === 'proCode') {
      // Wait for text editor to fully initialize
      await new Promise((resolve) => setTimeout(resolve, 200));

      // Show the preview side panel (column 2)
      await engine.createPreview(uri, { viewColumn: vscode.ViewColumn.Beside });
    }
  }

  // Switch to Easy Mode command
  const switchToEasyModeCommand = vscode.commands.registerCommand(
    'salesforce-previewer.switchToEasyMode',
    async () => {
      const config = vscode.workspace.getConfiguration('salesforce-previewer');
      await config.update('mode', 'easyMode', vscode.ConfigurationTarget.Workspace);

      // Automatically reload the active file to apply the new mode
      await reloadActiveFile();

      vscode.window.showInformationMessage('Switched to Easy Mode (Full-screen Preview).');
    }
  );

  // Switch to Pro Code Mode command
  const switchToProModeCommand = vscode.commands.registerCommand(
    'salesforce-previewer.switchToProMode',
    async () => {
      const config = vscode.workspace.getConfiguration('salesforce-previewer');
      await config.update('mode', 'proCode', vscode.ConfigurationTarget.Workspace);

      // Automatically reload the active file to apply the new mode
      await reloadActiveFile();

      vscode.window.showInformationMessage('Switched to Pro Code Mode (Text + Side Panel).');
    }
  );

  // Register all commands
  context.subscriptions.push(
    showPreviewCommand,
    refreshPreviewCommand,
    closePreviewCommand,
    startServerCommand,
    stopServerCommand,
    restartServerCommand,
    serverStatusCommand,
    switchToEasyModeCommand,
    switchToProModeCommand
  );
}
