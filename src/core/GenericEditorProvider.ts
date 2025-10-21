/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import * as vscode from 'vscode';
import { PluginManager } from './PluginManager';
import { VisualizationMode } from '../sdk/types/VisualizationMode';
import { EditorContext } from '../sdk';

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
      // No custom editor available, open as text + side panel
      await this.openAsTextEditor(document, webviewPanel);
      return;
    }

    const editor = plugin.editor;

    if (
      editor &&
      typeof editor.renderEditor === 'function' &&
      this.getEnableCustomEditorsSetting()
    ) {
      try {
        const renderedHtml = await editor.renderEditor(document, {} as EditorContext);

        if (renderedHtml && renderedHtml.trim()) {
          webviewPanel.webview.html = renderedHtml;
          return; // Success - don't fallback
        }
      } catch (error) {
        console.error('[GenericEditorProvider] Error in custom editor:', error);
        // Fallback to text editor
        await this.openAsTextEditor(document, webviewPanel);
        vscode.window.showErrorMessage(
          `Custom editor error: ${error instanceof Error ? error.message : String(error)}`
        );
        return;
      }
    }

    // Fallback to text editor if editor doesn't implement the interface
    await this.openAsTextEditor(document, webviewPanel);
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
      vscode.commands.executeCommand('workbench.action.closeActiveEditor');
      await vscode.window.showTextDocument(document.uri, {
        preview: true,
        viewColumn: vscode.ViewColumn.Active,
      });
      webviewPanel.dispose();
    } catch (error) {
      console.error('[GenericEditorProvider] Failed to fallback to text editor:', error);
      vscode.window.showErrorMessage(
        `Failed to open file in text editor: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  private getEnableCustomEditorsSetting(): boolean {
    const config = vscode.workspace.getConfiguration(undefined, null);
    const setting = config.get<boolean>(
      'salesforce-metadata-visualizer.enableCustomEditors',
      false
    );
    return !!setting;
  }
}
