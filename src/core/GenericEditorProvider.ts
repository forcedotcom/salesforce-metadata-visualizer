/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import * as vscode from 'vscode';
import { PluginManager } from './PluginManager';
import { VisualizationMode } from '../sdk/types/VisualizationMode';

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
      webviewPanel.dispose();
      // Open as text editor in the background
      await vscode.window.showTextDocument(document.uri, {
        preview: false,
        viewColumn: vscode.ViewColumn.One,
        preserveFocus: false,
      });
      return;
    }

    // Easy Mode: Check if plugin has custom editor support
    const plugin = this.pluginManager.findPluginForFile(filePath);

    if (!plugin || !plugin.editor) {
      // No custom editor available, open as text + side panel
      webviewPanel.dispose();
      await vscode.window.showTextDocument(document.uri, {
        preview: false,
        viewColumn: vscode.ViewColumn.One,
        preserveFocus: false,
      });
      return;
    }

    const editor = plugin.editor;

    if (editor && typeof editor.resolveCustomTextEditor === 'function') {
      try {
        return await editor.resolveCustomTextEditor(document, webviewPanel, _token);
      } catch (error) {
        console.error('[GenericEditorProvider] Error in custom editor:', error);
        // Fallback to text editor
        webviewPanel.dispose();
        await vscode.window.showTextDocument(document.uri, {
          preview: false,
          viewColumn: vscode.ViewColumn.One,
          preserveFocus: false,
        });
        vscode.window.showErrorMessage(
          `Custom editor error: ${error instanceof Error ? error.message : String(error)}`
        );
        return;
      }
    }

    // Fallback to text editor if editor doesn't implement the interface
    webviewPanel.dispose();
    await vscode.window.showTextDocument(document.uri, {
      preview: false,
      viewColumn: vscode.ViewColumn.One,
      preserveFocus: false,
    });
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
}
