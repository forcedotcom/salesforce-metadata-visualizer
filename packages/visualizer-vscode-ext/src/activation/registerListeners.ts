/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import * as path from 'path';
import { ITelemetry } from '@salesforce/metadata-core-sdk';
import { VSCodeVisualizationEngine } from '../visualization/VSCodeVisualizationEngine';
import { WebviewHost } from '../visualization/webview/WebviewHost';

/**
 * Tracking state for listener (needs to be module-level to allow reset from commands)
 */
let debounceTimer: NodeJS.Timeout | undefined;
let lastProcessedFile: string | undefined;

/**
 * Register event listeners for automatic visualization updates
 *
 * Uses VSCodeVisualizationEngine which handles both parsing and rendering
 */
export function registerListeners(
  context: vscode.ExtensionContext,
  engine: VSCodeVisualizationEngine,
  telemetry?: ITelemetry
): void {
  /**
   * Check if autoLoadVisualization is enabled
   */
  function isAutoLoadEnabled(): boolean {
    return engine.getConfig().get<boolean>('autoLoadVisualization', false) ?? false;
  }

  /**
   * Update context variable based on file visualization capability
   * Bascially checks if the active file opened has a registered visualization, if so returns true via engine.canVisualize
   */
  async function setShowVisualizationBtnContext(canVisualize: boolean): Promise<void> {
    await vscode.commands.executeCommand(
      'setContext',
      'sf.metadata.viz.ctx.showVisualizationButton',
      canVisualize
    );
  }

  // Update context variable when active editor changes
  const onDidChangeActiveTextEditor = vscode.window.onDidChangeActiveTextEditor(
    async (editor: vscode.TextEditor | undefined) => {
      // Clear any pending debounce
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }

      if (!editor) {
        await setShowVisualizationBtnContext(false);
        return;
      }

      const filePath = editor.document.fileName;

      // Update context variable based on file visualization capability
      await setShowVisualizationBtnContext(engine.canVisualize(filePath));

      // Skip if we just processed this file (prevent duplicate renders)
      if (filePath === lastProcessedFile) {
        return;
      }

      // Only auto-load if autoLoadVisualization is enabled
      if (!isAutoLoadEnabled()) {
        lastProcessedFile = undefined;
        return;
      }

      // Show side panel visualization
      if (engine.canVisualize(filePath)) {
        // Debounce to prevent rapid re-renders
        debounceTimer = setTimeout(async () => {
          lastProcessedFile = filePath;
          const start = Date.now();
          try {
            await engine.visualizeAndRender(editor.document.uri, context.extensionUri);
            telemetry?.sendEvent(
              'command.executed',
              {
                commandId: 'sf.metadata.viz.autoload',
                status: 'success',
                trigger: 'onDidChangeActiveTextEditor',
                fileExtension: path.extname(filePath) || 'unknown',
              },
              { executionTimeMs: Date.now() - start }
            );
          } catch (error) {
            telemetry?.sendEvent(
              'command.error',
              {
                commandId: 'sf.metadata.viz.autoload',
                status: 'error',
                trigger: 'onDidChangeActiveTextEditor',
                fileExtension: path.extname(filePath) || 'unknown',
              },
              { executionTimeMs: Date.now() - start }
            );
            telemetry?.sendException('command.error', error, {
              commandId: 'sf.metadata.viz.autoload',
              trigger: 'onDidChangeActiveTextEditor',
            });
          }
        }, 50);
      } else {
        lastProcessedFile = undefined;
      }
    }
  );

  const onDidChangeTextDocument = vscode.workspace.onDidChangeTextDocument(async (e) => {
    const document = e.document;
    // Show loading only if the panel is showing visualization
    // of the current file or its dependencies
    if (
      engine.canVisualize(document.fileName) &&
      engine.activeVizPaths.some((path) => path === document.fileName)
    ) {
      setTimeout(async () => {
        await engine.visualizeAndRender(document.uri, context.extensionUri);
      }, 10);
    }
  });

  // Refresh visualization panel when files are saved
  const onDidSaveTextDocument = vscode.workspace.onDidSaveTextDocument(
    async (document: vscode.TextDocument) => {
      // Only auto-refresh if autoLoadVisualization is enabled
      if (!isAutoLoadEnabled()) {
        return;
      }

      const editor = vscode.window.visibleTextEditors.find(
        (editor) => editor.document === document
      );
      if (!editor) {
        return;
      }

      // Refresh side panel visualization if file can be visualized
      if (engine.canVisualize(document.fileName)) {
        await engine.visualizeAndRender(document.uri, context.extensionUri);
      }
    }
  );

  // Initialize context variable on startup
  const activeEditor = vscode.window.activeTextEditor;
  if (activeEditor) {
    setShowVisualizationBtnContext(engine.canVisualize(activeEditor.document.fileName));
  } else {
    setShowVisualizationBtnContext(false);
  }

  // Redirect files that open in webview column to first column
  const onDidChangeVisibleTextEditors = vscode.window.onDidChangeVisibleTextEditors(
    (editors: readonly vscode.TextEditor[]) => {
      const webviewHost = WebviewHost.currentPanel;
      if (!webviewHost || !webviewHost.isVisible()) {
        return;
      }

      const webviewColumn = webviewHost.getViewColumn();
      if (!webviewColumn) {
        return;
      }

      // Find any text editors that opened in the webview column
      const editorsInWebviewColumn = editors.filter(
        (editor) =>
          editor.viewColumn === webviewColumn &&
          !editor.document.isUntitled &&
          editor.document.uri.scheme === 'file'
      );

      // Redirect each editor to first column
      editorsInWebviewColumn.forEach(async (editor) => {
        try {
          // Open in first column and close the one in webview column
          await vscode.window.showTextDocument(editor.document.uri, {
            viewColumn: vscode.ViewColumn.One,
            preview: false,
            preserveFocus: false,
          });

          // Close the editor in webview column after a brief delay
          setTimeout(async () => {
            try {
              // Find and close the specific tab in webview column
              const webviewTabGroup = vscode.window.tabGroups.all.find(
                (group) => group.viewColumn === webviewColumn
              );

              if (webviewTabGroup) {
                const targetTab = webviewTabGroup.tabs.find(
                  (tab) =>
                    tab.input instanceof vscode.TabInputText &&
                    tab.input.uri.fsPath === editor.document.uri.fsPath
                );

                if (targetTab) {
                  await vscode.window.tabGroups.close(targetTab);
                }
              }
            } catch (closeError) {
              console.error('Failed to close tab in webview column:', closeError);
            }
          }, 50);
        } catch (error) {
          console.error('Failed to redirect editor from webview column:', error);
        }
      });
    }
  );

  context.subscriptions.push(
    onDidChangeActiveTextEditor,
    onDidChangeTextDocument,
    onDidSaveTextDocument,
    onDidChangeVisibleTextEditors
  );
}
