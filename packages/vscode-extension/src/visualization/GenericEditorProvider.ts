/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import * as vscode from 'vscode';
import { PluginManager } from 'salesforce-metadata-visualizer';
import { VisualizationMode } from '../types/VisualizationMode';

export class GenericEditorProvider implements vscode.CustomTextEditorProvider {
  private pluginManager: PluginManager;

  constructor(pluginManager: PluginManager) {
    this.pluginManager = pluginManager;
  }

  async resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken
  ): Promise<void> {
    const filePath = document.uri.fsPath;
    const mode = this.getMode();

    // Pro Code Mode: Let file open as text, dispose this custom editor, PreviewManager will show side panel
    if (mode === VisualizationMode.PRO_CODE) {
      await this.openAsTextEditor(document, webviewPanel);
      return;
    }

    // Easy Mode: Check if plugin has custom editor support
    const plugin = this.pluginManager.findPluginForFile(filePath);

    if (!plugin || !plugin.editor) {
      // No custom editor available - fallback to Pro Code mode (text + side panel)
      await this.openAsTextEditorWithVisualization(document, webviewPanel);
      return;
    }

    const editor = plugin.editor;

    // In Easy Mode, attempt to render custom editor if plugin supports it
    if (editor && typeof editor.renderEditor === 'function') {
      try {
        // Convert VS Code TextDocument to platform-agnostic DocumentContent
        const documentContent = {
          filePath: document.uri.fsPath,
          content: document.getText(),
          languageId: document.languageId,
          isDirty: document.isDirty,
        };

        const renderedHtml = await editor.renderEditor(documentContent, {} as any);

        if (renderedHtml && renderedHtml.trim()) {
          webviewPanel.webview.html = renderedHtml;
          return; // Success - don't fallback
        }
      } catch (error) {
        console.error('[GenericEditorProvider] Error in custom editor:', error);
        // Fallback to Pro Code mode (text + side panel)
        await this.openAsTextEditorWithVisualization(document, webviewPanel);
        vscode.window.showErrorMessage(
          `Custom editor error, falling back to Pro Code mode: ${error instanceof Error ? error.message : String(error)}`
        );
        return;
      }
    }

    // Fallback to Pro Code mode if editor doesn't implement the interface
    await this.openAsTextEditorWithVisualization(document, webviewPanel);
  }

  private getMode(): VisualizationMode {
    const config = vscode.workspace.getConfiguration(undefined, null);
    const mode = config.get<string>(
      'salesforce-metadata-visualizer.mode',
      VisualizationMode.PRO_CODE
    );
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
      console.error('[GenericEditorProvider] Failed to open as text editor:', error);
      webviewPanel.dispose(); // Dispose on error
      vscode.window.showErrorMessage(
        `Failed to open file in text editor: ${error instanceof Error ? error.message : String(error)}`
      );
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
      console.error('[GenericEditorProvider] Failed to open with visualization:', error);
      webviewPanel.dispose();
      vscode.window.showErrorMessage(
        `Failed to open file with visualization: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
}
