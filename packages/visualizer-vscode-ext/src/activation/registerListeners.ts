/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { ITelemetry } from '@salesforce/metadata-core-sdk';
import { VSCodeVisualizationEngine } from '../visualization/VSCodeVisualizationEngine';
import { WebviewHost } from '../visualization/webview/WebviewHost';

/**
 * Tracking state for listener (needs to be module-level to allow reset from commands)
 */
let debounceTimer: NodeJS.Timeout | undefined;
let lastProcessedFile: string | undefined;

/**
 * Low-noise hint shown when a file-driven listener is suppressed because the panel
 * is showing an in-memory payload preview. Points at closing the panel to resume —
 * closing the tab disposes the singleton and clears the preview flag (no separate
 * command needed). Shown via the status bar (auto-dismisses) rather than a modal
 * toast so it doesn't nag on every save/editor switch.
 */
const PAYLOAD_PREVIEW_HINT =
  'Visualizer is showing an in-memory preview — close the preview panel to resume file visualization.';
const PAYLOAD_PREVIEW_HINT_MS = 4000;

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

      // Don't let switching editors clobber a live in-memory payload preview.
      if (engine.isShowingPayloadPreview) {
        vscode.window.setStatusBarMessage(PAYLOAD_PREVIEW_HINT, PAYLOAD_PREVIEW_HINT_MS);
        return;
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

        // Track context preservation when autoload is disabled
        sendContextPreservedEvent(engine, telemetry, filePath, 'autoloadDisabled');
        return;
      }

      // Show side panel visualization
      if (engine.canVisualize(filePath)) {
        // Debounce to prevent rapid re-renders
        debounceTimer = setTimeout(async () => {
          lastProcessedFile = filePath;
          try {
            if (telemetry) {
              await telemetry.withSpan(
                'command.autoload',
                async (span) => {
                  span.setAttribute('trigger', 'onDidChangeActiveTextEditor');
                  span.setAttribute(
                    'fileExtension',
                    engine.getFileSystem().extname(filePath) || 'unknown'
                  );
                  await engine.visualizeAndRender(editor.document.uri, context.extensionUri);
                },
                { commandId: 'sf.metadata.viz.autoload' }
              );
            } else {
              // Fallback when telemetry is not available
              await engine.visualizeAndRender(editor.document.uri, context.extensionUri);
            }
          } catch {
            // Error already recorded by withSpan (status: 'error', errorType, errorMessage)
          }
        }, 50);
      } else {
        lastProcessedFile = undefined;

        // Track context preservation when the new file has no matching plugin
        sendContextPreservedEvent(engine, telemetry, filePath, 'fileNotVisualizable');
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
      // Don't let a save clobber a live in-memory payload preview.
      if (engine.isShowingPayloadPreview) {
        vscode.window.setStatusBarMessage(PAYLOAD_PREVIEW_HINT, PAYLOAD_PREVIEW_HINT_MS);
        return;
      }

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

  // Track settings changes for telemetry (Auto-Open & Decoupled Mode)
  const SETTINGS_TO_TRACK = ['autoLoadVisualization'] as const;
  const CONFIG_SECTION = 'salesforce.metadataVisualizer';

  const onDidChangeConfiguration = vscode.workspace.onDidChangeConfiguration((event) => {
    if (!telemetry || !event.affectsConfiguration(CONFIG_SECTION)) {
      return;
    }
    try {
      const config = vscode.workspace.getConfiguration(CONFIG_SECTION);
      for (const key of SETTINGS_TO_TRACK) {
        if (event.affectsConfiguration(`${CONFIG_SECTION}.${key}`)) {
          const newValue = config.get(key);
          telemetry.sendEvent('settings.changed', {
            settingKey: key,
            newValue: String(newValue ?? ''),
          });
        }
      }
    } catch (error) {
      engine.getLogger().warn('[Telemetry] Failed to send settings.changed event:', error);
    }
  });

  // Initialize context variable on startup
  const activeEditor = vscode.window.activeTextEditor;
  if (activeEditor) {
    setShowVisualizationBtnContext(engine.canVisualize(activeEditor.document.fileName));
  } else {
    setShowVisualizationBtnContext(false);
  }

  context.subscriptions.push(
    onDidChangeActiveTextEditor,
    onDidChangeTextDocument,
    onDidSaveTextDocument,
    onDidChangeConfiguration
  );
}

/**
 * Send context preservation event when the active editor changes
 * but the visualization panel stays on the previous file.
 */
function sendContextPreservedEvent(
  engine: VSCodeVisualizationEngine,
  telemetry: ITelemetry | undefined,
  newEditorFilePath: string,
  reason: 'autoloadDisabled' | 'fileNotVisualizable'
): void {
  if (!telemetry) {
    return;
  }
  try {
    const webviewHost = WebviewHost.currentPanel;
    if (!webviewHost || !webviewHost.isVisible()) {
      return;
    }

    const session = engine.getSession();
    if (!session) {
      return;
    }

    // Only send if the viz is showing a different file than the new editor
    if (session.currentFilePath === newEditorFilePath) {
      return;
    }

    telemetry.sendEvent('session.contextPreserved', {
      sessionId: session.sessionId,
      reason,
      preservedPluginId: session.currentPluginId,
      preservedFileExtension: session.currentFileExtension,
      newEditorFileExtension: engine.getFileSystem().extname(newEditorFilePath) || 'unknown',
    });
  } catch (error) {
    engine.getLogger().warn('[Telemetry] Failed to send session.contextPreserved event:', error);
  }
}
