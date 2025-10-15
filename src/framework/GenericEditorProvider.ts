import * as vscode from 'vscode';
import { PluginManager } from './PluginManager';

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

    // Find appropriate plugin
    const plugin = this.pluginManager.findPluginForFile(filePath);

    if (!plugin || !plugin.editor || !this.getEnableCustomEditorsSetting()) {
      await this.openAsTextEditor(document, webviewPanel);
      return;
    }

    const editor = plugin.editor;

    if (editor && typeof editor.resolveCustomTextEditor === 'function') {
      try {
        return await editor.resolveCustomTextEditor(document, webviewPanel, _token);
      } catch {
        await this.openAsTextEditor(document, webviewPanel);
        return;
      }
    }

    // Fallback to text editor if provider is not available
    await this.openAsTextEditor(document, webviewPanel);
  }

  private async openAsTextEditor(document: vscode.TextDocument, webviewPanel: vscode.WebviewPanel): Promise<void> {
    try {
      vscode.commands.executeCommand('workbench.action.closeActiveEditor');
      await vscode.window.showTextDocument(document.uri, {
        preview: true,
        viewColumn: vscode.ViewColumn.Active
      });
      webviewPanel.dispose();
    } catch (error) {
      console.error('[GenericEditorProvider] Failed to fallback to text editor:', error);
      vscode.window.showErrorMessage(`Failed to open file in text editor: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private getEnableCustomEditorsSetting(): boolean {
    const config = vscode.workspace.getConfiguration(undefined, null);
    const setting = config.get<boolean>('salesforce-metadata-visualizer.enableCustomEditors', false);
    return !!setting;
  }
}


