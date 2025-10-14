import * as vscode from 'vscode';
import { getEditorPluginRegistry } from './PluginRegistry';

export class GenericEditorProvider implements vscode.CustomTextEditorProvider {
  async resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken
  ): Promise<void> {
    const registry = getEditorPluginRegistry();
    const fileName = document.fileName;
    const matching = registry.getMatchingPlugins(fileName);
    if (matching.length === 0) {
      await this.openAsTextEditor(document, webviewPanel);
      return;
    }

    // Prefer a plugin marked as default, else first
    const selected = matching.find(p => p.priority === 'default') || matching[0];
    let provider = registry.getProviderInstance(selected.id);
    if (!provider && selected.getProvider) {
      provider = selected.getProvider();
      if (provider) {
        registry.setProviderInstance(selected.id, provider);
      }
    }

    if (provider && typeof provider.resolveCustomTextEditor === 'function') {
      try {
        return await provider.resolveCustomTextEditor(document, webviewPanel, _token);
      } catch {
        await this.openAsTextEditor(document, webviewPanel);
        return;
      }
    }

    // Fallback to text editor if provider is not available
    await this.openAsTextEditor(document, webviewPanel);
  }

  private escape(input: string): string {
    return input.replace(/[&<>]/g, s => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[s] as string));
  }

  private async openAsTextEditor(document: vscode.TextDocument, webviewPanel: vscode.WebviewPanel): Promise<void> {
    try {
      // Defer the disposal and reopening to avoid race conditions
      // Use setImmediate to ensure we're outside the current call stack
      setImmediate(async () => {
        try {
          // Open the document in the default text editor first
          await vscode.window.showTextDocument(document.uri, {
            preview: false,
            viewColumn: vscode.ViewColumn.Active
          });
          
          // Then dispose the custom editor panel after a short delay
          setTimeout(() => {
            if (!webviewPanel.visible) {
              webviewPanel.dispose();
            }
          }, 100);
        } catch (error) {
          console.error('[GenericEditorProvider] Failed to open text editor:', error);
          vscode.window.showErrorMessage(`Failed to open file in text editor: ${error instanceof Error ? error.message : String(error)}`);
        }
      });
    } catch (error) {
      console.error('[GenericEditorProvider] Failed to fallback to text editor:', error);
      vscode.window.showErrorMessage(`Failed to open file in text editor: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}


