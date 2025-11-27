/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import * as vscode from 'vscode';
import { VisualizationMode } from '../types/VisualizationMode';
import { VSCodeVisualizationEngine } from './VSCodeVisualizationEngine';

/**
 * Resolves visualization mode and routes file opening behavior accordingly
 * - Easy Mode: Renders visualization directly into custom editor panel
 * - Pro Code: Opens as text editor with side panel visualization
 */
export class VisualizationModeResolver implements vscode.CustomTextEditorProvider {
  private engine: VSCodeVisualizationEngine;
  private extensionUri: vscode.Uri;

  constructor(engine: VSCodeVisualizationEngine, extensionUri: vscode.Uri) {
    this.engine = engine;
    this.extensionUri = extensionUri;
  }

  async resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken
  ): Promise<void> {
    const mode = this.getMode();

    // Pro Code Mode: Let file open as text, dispose this custom editor, visualizer will show side panel
    if (mode === VisualizationMode.PRO_CODE) {
      await this.openAsTextEditor(document, webviewPanel);
      return;
    }

    // Easy Mode: Render directly into the provided webview panel
    try {
      // Render using the engine, providing the existing webview panel
      await this.engine.visualizeAndRender(
        document.uri,
        this.extensionUri,
        VisualizationMode.EASY_MODE,
        webviewPanel // Pass existing panel to reuse it
      );
    } catch (error) {
      const errorMsg = `[VisualizationModeResolver] Failed to render Easy Mode, falling back to Pro Code: ${error instanceof Error ? error.message : String(error)}`;
      console.error(errorMsg);
      // Fallback to Pro Code mode
      await this.openAsTextEditorWithVisualization(document, webviewPanel);
    }
  }

  private getMode(): VisualizationMode {
    const config = vscode.workspace.getConfiguration('salesforce-metadata-visualizer');
    const mode = config.get<string>('mode', VisualizationMode.PRO_CODE);
    return mode === VisualizationMode.EASY_MODE
      ? VisualizationMode.EASY_MODE
      : VisualizationMode.PRO_CODE;
  }

  private async openAsTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel
  ): Promise<void> {
    try {
      await vscode.window.showTextDocument(document.uri, {
        preview: false, // false = permanent tab, true = preview tab (gets replaced)
        viewColumn: vscode.ViewColumn.One,
        preserveFocus: false,
      });

      // Dispose webview after a small delay to ensure text editor is fully active
      setTimeout(() => {
        webviewPanel.dispose();
      }, 100);
    } catch (error) {
      webviewPanel.dispose();
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error('[VisualizationModeResolver] Failed to open as text editor:', errorMsg);
      vscode.window.showErrorMessage(`Failed to open file in text editor: ${errorMsg}`);
    }
  }

  /**
   * Open as text editor AND trigger side panel visualization (Pro Code mode fallback)
   */
  private async openAsTextEditorWithVisualization(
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

      // Trigger side panel visualization via command
      // This ensures Pro Code mode behavior (text + side panel) as fallback
      setTimeout(() => {
        vscode.commands.executeCommand('salesforce-metadata.showVisualizer');
      }, 200);
    } catch (error) {
      webviewPanel.dispose();
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error('[VisualizationModeResolver] Failed to open with visualization:', errorMsg);
      vscode.window.showErrorMessage(`Failed to open file with visualization: ${errorMsg}`);
    }
  }
}
