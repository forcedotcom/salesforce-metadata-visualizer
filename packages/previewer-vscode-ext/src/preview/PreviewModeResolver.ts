/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { PluginManager } from 'salesforce-metadata-visualizer-core';
import { VSCodePreviewEngine } from './VSCodePreviewEngine';
import { PreviewMode } from '../types/PreviewMode';

/**
 * Resolves preview mode and routes file opening behavior accordingly
 * - Easy Mode: Renders preview directly into custom editor panel
 * - Pro Code: Opens as text editor with side panel preview
 */
export class PreviewModeResolver implements vscode.CustomTextEditorProvider {
  private pluginManager: PluginManager;
  private engine: VSCodePreviewEngine;
  private extensionUri: vscode.Uri;

  constructor(pluginManager: PluginManager, engine: VSCodePreviewEngine, extensionUri: vscode.Uri) {
    this.pluginManager = pluginManager;
    this.engine = engine;
    this.extensionUri = extensionUri;
  }

  async resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken
  ): Promise<void> {
    // Check if this file can actually be previewed
    const filePath = document.uri.fsPath;
    const canPreview = this.pluginManager.isSupportedFileForPreview(filePath);

    if (!canPreview) {
      await this.openAsTextEditor(document, webviewPanel);
      return;
    }

    const mode = this.getMode();

    // Pro Code Mode: Let file open as text, dispose this custom editor, side panel will be shown
    if (mode === PreviewMode.PRO_CODE) {
      await this.openAsTextEditor(document, webviewPanel);
      return;
    }

    // Easy Mode: Render preview directly into the provided webview panel
    try {
      await this.engine.createPreview(document.uri, {
        mode: PreviewMode.EASY_MODE,
        preserveFocus: false,
        existingPanel: webviewPanel, // Pass the custom editor's panel
      });
    } catch (error) {
      console.error(
        `[PreviewModeResolver] Failed to render Easy Mode, falling back to Pro Code:`,
        error
      );
      // Fallback to Pro Code mode
      await this.openAsTextEditorWithPreview(document, webviewPanel);
    }
  }

  private getMode(): PreviewMode {
    const config = vscode.workspace.getConfiguration('salesforce-previewer');
    const mode = config.get<string>('mode', 'proCode');
    return mode === 'easyMode' ? PreviewMode.EASY_MODE : PreviewMode.PRO_CODE;
  }

  private async openAsTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel
  ): Promise<void> {
    try {
      await vscode.window.showTextDocument(document.uri, {
        preview: false,
        viewColumn: vscode.ViewColumn.One,
        preserveFocus: false,
      });

      // Dispose webview after a small delay to ensure text editor is fully active
      setTimeout(() => {
        webviewPanel.dispose();
      }, 100);
    } catch (error) {
      console.error('[PreviewModeResolver] Failed to open as text editor:', error);
      webviewPanel.dispose(); // Dispose on error
      vscode.window.showErrorMessage(
        `Failed to open file in text editor: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Open as text editor AND trigger side panel preview (Pro Code mode fallback)
   */
  private async openAsTextEditorWithPreview(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel
  ): Promise<void> {
    try {
      await vscode.window.showTextDocument(document.uri, {
        preview: false,
        viewColumn: vscode.ViewColumn.One,
        preserveFocus: false,
      });

      // Dispose custom editor webview
      setTimeout(() => {
        webviewPanel.dispose();
      }, 100);

      // Trigger side panel preview via command
      setTimeout(() => {
        vscode.commands.executeCommand('salesforce-previewer.showPreview');
      }, 200);
    } catch (error) {
      console.error('[PreviewModeResolver] Failed to open with preview:', error);
      webviewPanel.dispose();
      vscode.window.showErrorMessage(
        `Failed to open file with preview: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
}
