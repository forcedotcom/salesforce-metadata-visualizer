/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { IVisualizationPlugin } from '@salesforce/metadata-core-sdk';
import { VSCodeVisualizationEngine } from '../visualization/VSCodeVisualizationEngine';

/**
 * Register all VS Code commands
 *
 * Uses VSCodeVisualizationEngine which handles both parsing and rendering
 */
export function registerCommands(
  context: vscode.ExtensionContext,
  engine: VSCodeVisualizationEngine
): void {
  // Visualize command - mode-agnostic, opens in rightmost column
  context.subscriptions.push(
    vscode.commands.registerCommand('sf.metadata.viz.showVisualizer', async () => {
      const activeEditor = vscode.window.activeTextEditor;
      if (!activeEditor) {
        // No active editor, do nothing. Ideally this should not happen as the command should be shown only if there is an active editor
        return;
      }

      const filePath = activeEditor.document.fileName;
      if (!engine.canVisualize(filePath)) {
        // No active editor, do nothing. Ideally this should not happen as the command should be shown only if there is an active editor
        return;
      }

      // Visualize and render the active file in the rightmost column
      await engine.visualizeAndRender(activeEditor.document.uri, context.extensionUri);
    })
  );

  // Maximize visualizer
  // This command will invoke the native maximize group command which will expand the current active tab group to full width
  // Additionally will preserve the opened tabs in other columns upon minimizing. Minimize icon is show upon executing maximize toggle.
  context.subscriptions.push(
    vscode.commands.registerCommand('sf.metadata.viz.visualizeFullScreen', () => {
      // This command is the key: it uses the built-in command.
      vscode.commands.executeCommand('workbench.action.toggleMaximizeEditorGroup');
    })
  );

  // List plugins
  context.subscriptions.push(
    vscode.commands.registerCommand('sf.metadata.viz.listPlugins', () => {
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
}
