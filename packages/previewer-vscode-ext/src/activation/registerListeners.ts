/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { VSCodePreviewEngine, PreviewMode } from '../preview/VSCodePreviewEngine';

/**
 * Register event listeners for previewer extension
 */
export function registerListeners(
  context: vscode.ExtensionContext,
  engine: VSCodePreviewEngine
): void {
  // Debounce timer for auto-creating previews
  let autoPreviewTimer: NodeJS.Timeout | undefined;
  // Track files being processed to prevent concurrent preview creation
  const creatingPreviews = new Set<string>();

  // Listen for active editor changes and auto-create/show preview in Pro Code mode
  const activeEditorChangeListener = vscode.window.onDidChangeActiveTextEditor(async (editor) => {
    if (!editor) {
      return;
    }

    const filePath = editor.document.uri.fsPath;

    // Clear any pending auto-preview
    if (autoPreviewTimer) {
      clearTimeout(autoPreviewTimer);
    }

    // Check if file can be previewed
    const canPreview = engine.canPreview(filePath);

    if (!canPreview) {
      return; // Not a previewable file
    }

    // Check if preview is already being created for this file
    if (creatingPreviews.has(filePath)) {
      return;
    }

    // Get mode configuration
    const config = vscode.workspace.getConfiguration('salesforce-previewer');
    const mode = config.get<string>('mode', 'proCode');

    // Check if preview already exists
    const existingPreview = engine.getPreview(filePath);

    if (mode === 'proCode') {
      if (existingPreview) {
        // Preview exists, just reveal it immediately
        existingPreview.getPanel().reveal();
      } else {
        // Debounce auto-create to avoid creating previews too frequently
        autoPreviewTimer = setTimeout(async () => {
          // Mark as being created
          creatingPreviews.add(filePath);
          try {
            await engine.createPreview(editor.document.uri, {
              mode: PreviewMode.PRO_CODE,
              viewColumn: vscode.ViewColumn.Beside,
            });
          } catch (error) {
            // Silent fail - user can manually trigger preview if needed
            console.error(`[registerListeners] Failed to auto-create preview:`, error);
          } finally {
            // Remove from creating set after a delay (allows for retry if needed)
            setTimeout(() => {
              creatingPreviews.delete(filePath);
            }, 1000);
          }
        }, 300); // Wait 300ms before creating preview
      }
    } else {
      // Easy Mode: Preview should already be created by custom editor
      if (existingPreview) {
        existingPreview.getPanel().reveal();
      }
    }
  });

  // Listen for document saves and refresh preview if active
  const documentSaveListener = vscode.workspace.onDidSaveTextDocument(async (document) => {
    const filePath = document.uri.fsPath;
    const preview = engine.getPreview(filePath);

    if (preview) {
      try {
        await engine.refreshPreview(document.uri);
      } catch (error) {
        // Silent fail - preview will update on next file change via hot reload
        console.debug('Failed to refresh preview on save:', error);
      }
    }
  });

  // Listen for configuration changes
  const configChangeListener = vscode.workspace.onDidChangeConfiguration((event) => {
    if (event.affectsConfiguration('salesforce-previewer')) {
      vscode.window.showInformationMessage(
        'Previewer configuration changed. Restart previews to apply changes.'
      );
    }
  });

  // Register all listeners
  context.subscriptions.push(
    activeEditorChangeListener,
    documentSaveListener,
    configChangeListener
  );
}
