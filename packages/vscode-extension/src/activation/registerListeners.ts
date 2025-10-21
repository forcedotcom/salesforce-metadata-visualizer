/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import * as vscode from 'vscode';
import { PluginManager, VisualizationEngine } from 'salesforce-metadata-visualizer';
import { PreviewManager } from '../core/PreviewManager';

/**
 * Register event listeners for automatic preview updates
 *
 * Follows the design pattern from TWO_REPO_DESIGN.md
 */
export function registerListeners(
  context: vscode.ExtensionContext,
  engine: VisualizationEngine,
  pluginManager: PluginManager,
  previewManager: PreviewManager
): void {
  let debounceTimer: NodeJS.Timeout | undefined;
  let lastProcessedFile: string | undefined;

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

      if (previewManager.isSupportedFile(filePath)) {
        // Debounce to prevent rapid re-renders
        debounceTimer = setTimeout(async () => {
          lastProcessedFile = filePath;
          await previewManager.showPreview(editor.document.uri, context.extensionUri);
        }, 150); // 150ms debounce
      } else {
        lastProcessedFile = undefined;
      }
    }
  );

  // Refresh preview when files are saved
  const onDidSaveTextDocument = vscode.workspace.onDidSaveTextDocument(
    async (document: vscode.TextDocument) => {
      const editor = vscode.window.visibleTextEditors.find(
        (editor) => editor.document === document
      );
      if (!editor) {
        return;
      }
      if (previewManager.isSupportedFile(document.fileName)) {
        await previewManager.showPreview(document.uri, context.extensionUri);
      }
    }
  );

  context.subscriptions.push(onDidChangeActiveTextEditor, onDidSaveTextDocument);
}
