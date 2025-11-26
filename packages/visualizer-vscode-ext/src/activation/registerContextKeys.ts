/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { PluginManager } from 'salesforce-metadata-visualizer-core';

/**
 * Registers dynamic context keys for VS Code 'when' clauses
 *
 * This enables context menu items to appear/disappear based on whether
 * a file can be visualized by any loaded plugin.
 *
 * Note: Context keys work well for editor menus (where there's always an active file),
 * but explorer menus use permissive filtering with validation in command handlers.
 */
export function registerContextKeys(
  context: vscode.ExtensionContext,
  pluginManager: PluginManager
): void {
  /**
   * Update the 'salesforce-metadata.canVisualize' context key
   * based on a file path
   */
  const updateContextForFile = (filePath: string | undefined) => {
    if (!filePath) {
      vscode.commands.executeCommand('setContext', 'salesforce-metadata.canVisualize', false);
      return;
    }

    const canVisualize = pluginManager.isSupportedFileForVisualization(filePath);
    vscode.commands.executeCommand('setContext', 'salesforce-metadata.canVisualize', canVisualize);
  };

  /**
   * Update context based on active text editor
   */
  const updateCanVisualizeContext = (editor: vscode.TextEditor | undefined) => {
    if (!editor) {
      vscode.commands.executeCommand('setContext', 'salesforce-metadata.canVisualize', false);
      return;
    }

    updateContextForFile(editor.document.fileName);
  };

  // Listen to active editor changes
  context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(updateCanVisualizeContext));

  // Listen to document changes (in case file is renamed/modified)
  context.subscriptions.push(
    vscode.workspace.onDidOpenTextDocument(() => {
      updateCanVisualizeContext(vscode.window.activeTextEditor);
    })
  );

  // Listen to visible text editors changes (handles split views)
  context.subscriptions.push(
    vscode.window.onDidChangeVisibleTextEditors(() => {
      // Update context based on currently active editor
      updateCanVisualizeContext(vscode.window.activeTextEditor);
    })
  );

  // Initial update
  updateCanVisualizeContext(vscode.window.activeTextEditor);
}
