/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import * as vscode from 'vscode';
import { VSCodeVisualizationEngine } from '../visualization/VSCodeVisualizationEngine';
import { VisualizationMode } from '../types/VisualizationMode';

/**
 * Tracking state for listener (needs to be module-level to allow reset from commands)
 */
let debounceTimer: NodeJS.Timeout | undefined;
let lastProcessedFile: string | undefined;

/**
 * Reset the last processed file tracking
 * Called when explicitly triggering visualization (e.g., mode switch)
 */
export function resetFileTracking(): void {
  lastProcessedFile = undefined;
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = undefined;
  }
}

/**
 * Register event listeners for automatic preview updates
 *
 * Uses VSCodeVisualizationEngine which handles both parsing and rendering
 */
export function registerListeners(
  context: vscode.ExtensionContext,
  engine: VSCodeVisualizationEngine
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
      
      // In Easy Mode, custom editor handles its own refresh - don't show side panel
      if (isEasyMode() && engine.canVisualize(document.fileName)) {
        return;
      }
      
      // Pro Code Mode: Refresh side panel preview
      if (engine.canVisualize(document.fileName)) {
        await engine.visualizeAndRender(document.uri, context.extensionUri);
      }
    }
  );

  context.subscriptions.push(onDidChangeActiveTextEditor, onDidSaveTextDocument);
}
