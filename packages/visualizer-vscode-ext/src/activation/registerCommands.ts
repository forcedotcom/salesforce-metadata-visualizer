/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { IVisualizationPlugin } from '@salesforce/metadata-core-sdk';
import { VSCodeVisualizationEngine } from '../visualization/VSCodeVisualizationEngine';
import { VisualizationMode } from '../types/VisualizationMode';

/**
 * Register all VS Code commands
 *
 * Uses VSCodeVisualizationEngine which handles both parsing and rendering
 */
export function registerCommands(
  context: vscode.ExtensionContext,
  engine: VSCodeVisualizationEngine
): void {
  // Visualize command handler
  const visualizeHandler = async (uri?: vscode.Uri) => {
    // 1. Determine the target file
    // If triggered from Explorer, 'uri' is provided.
    // If triggered from Command Palette/Shortcut, use active editor.
    let targetUri = uri;
    if (!targetUri && vscode.window.activeTextEditor) {
      targetUri = vscode.window.activeTextEditor.document.uri;
    }

    if (!targetUri) {
      vscode.window.showInformationMessage('Please select a file to visualize.');
      return;
    }

    const filePath = targetUri.fsPath;

    // 2. Check if the specific file is supported
    if (!engine.canVisualize(filePath)) {
      vscode.window.showInformationMessage(
        `No visualizer available for: ${vscode.workspace.asRelativePath(filePath)}`
      );
      return;
    }

    // If triggered from explorer/context, ensure the file is open in the editor (Col 1)
    // This ensures we get the split view (Text Left | Visualizer Right)
    // BUT: Only force this if the file is not already visible.
    // If it is visible (e.g. user right-clicked in a split pane), respect their current layout.
    if (uri) {
      const isVisible = vscode.window.visibleTextEditors.some(
        (editor) => editor.document.uri.fsPath === uri.fsPath
      );

      if (!isVisible) {
        await vscode.window.showTextDocument(uri, { viewColumn: vscode.ViewColumn.One });
      }
    }

    // 3. Visualize and render the active file in the rightmost column
    await engine.visualizeAndRender(targetUri, context.extensionUri);
  };

  // Visualize command - mode-agnostic, opens in rightmost column
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.showVisualizer', visualizeHandler)
  );

  // Visualize button command - Else shortcut key shows in the top-right also
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.showVisualizerButton', visualizeHandler)
  );

  // Maximize visualizer
  // This command will invoke the native maximize group command which will expand the current active tab group to full width
  // Additionally will preserve the opened tabs in other columns upon minimizing. Minimize icon is show upon executing maximize toggle.
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.visualizeFullScreen', () => {
      // This command is the key: it uses the built-in command.
      vscode.commands.executeCommand('workbench.action.toggleMaximizeEditorGroup');
    })
  );

  // List plugins
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.listPlugins', () => {
      const plugins = engine['pluginManager'].getAllVisualizerPlugins();

      if (plugins.length === 0) {
        vscode.window.showInformationMessage('No visualizer plugins loaded.');
        return;
      }

      const pluginInfo = plugins
        .map(
          (p: IVisualizationPlugin) =>
            `• ${p.metadata.name} v${p.metadata.version}\n  ID: ${p.metadata.id}\n  Author: ${p.metadata.author}\n  Supports: ${p.metadata.filePatterns.join(', ')}`
        )
        .join('\n\n');

      vscode.window.showInformationMessage(`Loaded Plugins (${plugins.length}):\n\n${pluginInfo}`, {
        modal: true,
      });
    })
  );

  // Refresh visualizer
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.refreshVisualizer', async () => {
      await engine.refreshVisualizer(context.extensionUri);
    })
  );

  // Close visualizer panel
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.closeVisualizerPanel', () => {
      engine.closeVisualizerPanel();
    })
  );

  // Reload plugins
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.reloadPlugins', async () => {
      try {
        await engine['pluginManager'].reloadAll();
        vscode.window.showInformationMessage('✅ Plugins reloaded!');
      } catch (error) {
        vscode.window.showErrorMessage(`Failed to reload plugins: ${error}`);
      }
    })
  );

  // Reveal storage
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.revealStorage', async () => {
      const storagePath = context.storageUri?.fsPath || context.globalStorageUri.fsPath;

      if (storagePath) {
        vscode.window
          .showInformationMessage(
            `Workspace Storage: ${storagePath}`,
            'Open in Finder/Explorer',
            'Copy Path'
          )
          .then((selection) => {
            if (selection === 'Open in Finder/Explorer') {
              vscode.env.openExternal(vscode.Uri.file(storagePath));
            } else if (selection === 'Copy Path') {
              vscode.env.clipboard.writeText(storagePath);
              vscode.window.showInformationMessage('Path copied to clipboard');
            }
          });
      } else {
        vscode.window.showErrorMessage('Workspace storage not available');
      }
    })
  );

  // Mode toggle commands
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.switchToEasyMode', async () => {
      const config = vscode.workspace.getConfiguration('salesforce-metadata-visualizer');
      await config.update(
        'mode',
        VisualizationMode.EASY_MODE,
        vscode.ConfigurationTarget.Workspace
      );

      // Automatically reload the active file to apply the new mode
      // This will close both webview panel and text editor, then reopen
      await reloadActiveFile();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.switchToProMode', async () => {
      const config = vscode.workspace.getConfiguration('salesforce-metadata-visualizer');
      await config.update('mode', VisualizationMode.PRO_CODE, vscode.ConfigurationTarget.Workspace);

      // Automatically reload the active file to apply the new mode
      // This will close both webview panel and text editor, then reopen
      await reloadActiveFile();
    })
  );

  /**
   * Helper function to properly reload the active file
   * Handles both text editors (Pro Code) and custom editors (Easy Mode)
   *
   * Process:
   * 1. Get URI from active editor or tab
   * 2. Close all open editors/webviews
   * 3. Reopen with mode-specific editor type and layout
   * 4. For Pro Code: Explicitly trigger side panel visualization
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
    const config = vscode.workspace.getConfiguration('salesforce-metadata-visualizer');
    const mode = config.get<string>('mode', VisualizationMode.PRO_CODE);

    // Determine editor type and layout based on mode
    const viewType = mode === VisualizationMode.EASY_MODE ? 'salesforce.metadataEditor' : 'default';
    const viewColumn =
      mode === VisualizationMode.EASY_MODE
        ? vscode.ViewColumn.Active // Easy Mode: Full-screen custom editor
        : vscode.ViewColumn.One; // Pro Code: Text editor in column 1

    // Close any existing webview panels and editors
    engine.closeVisualizerPanel();
    await vscode.commands.executeCommand('workbench.action.closeActiveEditor');

    // Wait for cleanup to complete
    await new Promise((resolve) => setTimeout(resolve, 150));

    // Reopen the file with mode-specific editor
    await vscode.commands.executeCommand('vscode.openWith', uri, viewType, viewColumn);

    // Pro Code mode: Explicitly trigger side panel visualization
    if (mode === VisualizationMode.PRO_CODE) {
      // Wait for text editor to fully initialize
      await new Promise((resolve) => setTimeout(resolve, 200));

      // Show the visualizer side panel (column 2)
      await engine.visualizeAndRender(uri, context.extensionUri, VisualizationMode.PRO_CODE);
    }
  }

  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.openAsText', async () => {
      const activeTab = vscode.window.tabGroups.activeTabGroup.activeTab;
      let targetUri: vscode.Uri | undefined;

      if (activeTab && activeTab.input && (activeTab.input as any).uri) {
        targetUri = (activeTab.input as any).uri as vscode.Uri;
      } else if (vscode.window.activeTextEditor) {
        targetUri = vscode.window.activeTextEditor.document.uri;
      }

      if (!targetUri) {
        vscode.window.showWarningMessage('No active file to open as text.');
        return;
      }

      try {
        await vscode.commands.executeCommand('vscode.openWith', targetUri, 'default');
      } catch {
        const document = await vscode.workspace.openTextDocument(targetUri);
        await vscode.window.showTextDocument(document, {
          preview: true,
          viewColumn: vscode.ViewColumn.Active,
        });
      }
    })
  );
}
