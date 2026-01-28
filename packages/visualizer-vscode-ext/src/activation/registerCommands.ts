/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { ITelemetry } from '@salesforce/metadata-core-sdk';
import { IVisualizationPlugin } from '@salesforce/metadata-core-sdk';
import { VSCodeVisualizationEngine } from '../visualization/VSCodeVisualizationEngine';

/**
 * Register all VS Code commands
 *
 * Uses VSCodeVisualizationEngine which handles both parsing and rendering
 */
export function registerCommands(
  context: vscode.ExtensionContext,
  engine: VSCodeVisualizationEngine,
  telemetry: ITelemetry
): void {
  // Visualize command - mode-agnostic, opens in rightmost column
  context.subscriptions.push(
    vscode.commands.registerCommand('sf.metadata.viz.showVisualizer', (uri?: vscode.Uri) =>
      commandWrapper('sf.metadata.viz.showVisualizer', telemetry, () =>
        visualizeHandler(uri, context, engine)
      )
    )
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
    vscode.commands.registerCommand('sf.metadata.viz.listPlugins', () =>
      commandWrapper('sf.metadata.viz.listPlugins', telemetry, () => {
        const plugins = engine['pluginManager'].getAllVisualizerPlugins();

        if (plugins.length === 0) {
          vscode.window.showInformationMessage('No visualizer plugins loaded.');
          return;
        }

        const pluginInfo = plugins
          .map((p: IVisualizationPlugin) => {
            const metadata = (p as any).metadata;
            return (
              `• ${metadata?.name || 'unknown'}\n` +
              `  ID: ${metadata?.id || 'unknown'}\n` +
              `  Author: ${metadata?.author || 'unknown'}\n` +
              `  Supports: ${metadata?.filePatterns?.join(', ') || 'none'}`
            );
          })
          .join('\n\n');

        vscode.window.showInformationMessage(
          `Loaded Plugins (${plugins.length}):\n\n${pluginInfo}`,
          {
            modal: true,
          }
        );
      })
    )
  );
}

async function commandWrapper(
  commandId: string,
  telemetry: ITelemetry,
  fn: () => Promise<void> | void,
  properties: Record<string, string> = {}
): Promise<void> {
  const start = Date.now();
  try {
    await fn();
    telemetry.sendEvent(
      'command.executed',
      { commandId, status: 'success', ...properties },
      { executionTimeMs: Date.now() - start }
    );
  } catch (error) {
    telemetry.sendEvent(
      'command.error',
      { commandId, status: 'error', ...properties },
      { executionTimeMs: Date.now() - start }
    );
    telemetry.sendException('command.error', error, { commandId, ...properties });
    throw error;
  }
}

/**
 * Handles the visualization logic
 */
const visualizeHandler = async (
  uri: vscode.Uri | undefined,
  context: vscode.ExtensionContext,
  engine: VSCodeVisualizationEngine
): Promise<void> => {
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
