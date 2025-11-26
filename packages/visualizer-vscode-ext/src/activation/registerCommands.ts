/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import * as path from 'path';
import { IVisualizationPlugin } from 'salesforce-metadata-visualizer-core';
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
  // Visualize (Full Pane / Easy Mode)
  // One-time action: Forces Easy Mode visualization regardless of setting
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'salesforce-metadata.visualizeFullPane',
      async (uri?: vscode.Uri) => {
        // Get target URI from context or active editor
        const targetUri = uri || vscode.window.activeTextEditor?.document.uri;
        if (!targetUri) {
          vscode.window.showWarningMessage('No file selected for visualization.');
          return;
        }

        const filePath = targetUri.fsPath;

        // Check if any plugin can handle this file
        if (!engine.canVisualize(filePath)) {
          vscode.window.showWarningMessage(
            `No visualizer plugin available for: ${path.basename(filePath)}`
          );
          vscode.commands.executeCommand('setContext', 'salesforce-metadata.canVisualize', false);
          return;
        }

        // Force Easy Mode (full pane) - one-time action, doesn't change setting
        await engine.visualizeAndRender(
          targetUri,
          context.extensionUri,
          VisualizationMode.EASY_MODE
        );
      }
    )
  );

  // Code + Visualisation (Split View / Pro Code)
  // One-time action: Forces Pro Code visualization regardless of setting
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'salesforce-metadata.visualizeSplitView',
      async (uri?: vscode.Uri) => {
        // Get target URI from context or active editor
        const targetUri = uri || vscode.window.activeTextEditor?.document.uri;
        if (!targetUri) {
          vscode.window.showWarningMessage('No file selected for visualization.');
          return;
        }

        const filePath = targetUri.fsPath;

        // Check if any plugin can handle this file
        if (!engine.canVisualize(filePath)) {
          vscode.window.showWarningMessage(
            `No visualizer plugin available for: ${path.basename(filePath)}`
          );
          vscode.commands.executeCommand('setContext', 'salesforce-metadata.canVisualize', false);
          return;
        }

        // Open text editor in column 1
        const document = await vscode.workspace.openTextDocument(targetUri);
        await vscode.window.showTextDocument(document, {
          viewColumn: vscode.ViewColumn.One,
          preserveFocus: false,
          preview: false,
        });

        // await engine.visualizeAndRender(
        //   targetUri,
        //   context.extensionUri,
        //   VisualizationMode.PRO_CODE
        // );
        vscode.commands.executeCommand('setContext', 'salesforce-metadata.canVisualize', true);
      }
    )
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

  // Refresh preview
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.refreshPreview', async () => {
      await engine.refreshPreview(context.extensionUri);
    })
  );

  // Close preview
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.closePreview', () => {
      engine.closePreview();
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
    engine.closePreview();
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
