/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { VSCodeVisualizationEngine } from '../visualization/VSCodeVisualizationEngine';
import { VisualizationMode } from '../types/VisualizationMode';
import { PluginManager } from 'salesforce-metadata-visualizer-core';

/**
 * Tracking state for listener (needs to be module-level to allow reset from commands)
 */
let debounceTimer: NodeJS.Timeout | undefined;
let lastProcessedFile: string | undefined;

const preSaveText = new Map<string, any>();

/**
 * Register event listeners for automatic preview updates
 *
 * Uses VSCodeVisualizationEngine which handles both parsing and rendering
 */
export function registerListeners(
  context: vscode.ExtensionContext,
  engine: VSCodeVisualizationEngine,
  pluginManager: PluginManager
): void {
  /**
   * Check if we're in Easy Mode
   */
  function isEasyMode(): boolean {
    const config = vscode.workspace.getConfiguration('salesforce-metadata-visualizer');
    const mode = config.get<string>('mode', VisualizationMode.PRO_CODE);
    return mode === VisualizationMode.EASY_MODE;
  }

  // Auto-show preview when switching to supported files
  const onDidChangeActiveTextEditor = vscode.window.onDidChangeActiveTextEditor(
    async (editor: vscode.TextEditor | undefined) => {
      // Clear any pending debounce
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }

      if (!editor) {
        return;
      }

      const filePath = editor.document.fileName;

      // Skip if we just processed this file (prevent duplicate renders)
      if (filePath === lastProcessedFile) {
        return;
      }

      // In Easy Mode, custom editor handles visualization - don't show side panel
      if (isEasyMode() && engine.canVisualize(filePath)) {
        lastProcessedFile = filePath;
        return;
      }

      // Pro Code Mode: Show side panel preview
      if (engine.canVisualize(filePath)) {
        // Debounce to prevent rapid re-renders
        debounceTimer = setTimeout(async () => {
          lastProcessedFile = filePath;
          await engine.visualizeAndRender(editor.document.uri, context.extensionUri);
        }, 50); // 150ms debounce
      } else {
        lastProcessedFile = undefined;
      }
    }
  );

  const onWillSaveTextDocument = vscode.workspace.onWillSaveTextDocument(async (e) => {
    const filePath = e.document.uri.fsPath.toString();
    const plugin = pluginManager.findVisualizerPluginForFile(filePath);
    if (plugin) {
      try {
        const data = await plugin.parser.parse(filePath);
        if (data !== null) {
          preSaveText.set(filePath, data); // "old" content
        }
      } catch (e) {
        // log error - failed to parse previous version
      }
    }
  });

  const onDidChangeTextDocument = vscode.workspace.onDidChangeTextDocument(async (e) => {
    const document = e.document;
    // Pro Code Mode: Refresh side panel preview
    // add debounce?
    if (engine.canVisualize(document.fileName)) {
      await engine.visualizeAndRender(document.uri, context.extensionUri);
    }
  });

  // Refresh preview when files are saved
  const onDidSaveTextDocument = vscode.workspace.onDidSaveTextDocument(
    async (document: vscode.TextDocument) => {
      const uri = document.uri.fsPath.toString();
      const oldData = preSaveText.get(uri) ?? '';
      preSaveText.delete(uri);

      const editor = vscode.window.visibleTextEditors.find(
        (editor) => editor.document === document
      );
      if (!editor && oldData === '') {
        return;
      }

      // In Easy Mode, custom editor handles its own refresh - don't show side panel
      if (isEasyMode() && engine.canVisualize(document.fileName)) {
        return;
      }

      // Pro Code Mode: Refresh side panel preview
      if (engine.canVisualize(document.fileName)) {
        await engine.visualizeAndRender(document.uri, context.extensionUri, oldData);
      }
    }
  );

  context.subscriptions.push(
    onDidChangeActiveTextEditor,
    onWillSaveTextDocument,
    onDidChangeTextDocument,
    onDidSaveTextDocument
  );
}
