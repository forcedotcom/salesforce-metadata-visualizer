import * as vscode from 'vscode';
import { PreviewManager } from './preview/PreviewManager';

let previewManager: PreviewManager;

export function activate(context: vscode.ExtensionContext) {
  console.log('Salesforce Metadata Visualizer extension is now active');

  // Initialize preview manager
  previewManager = new PreviewManager();

  // Register command to manually show visualizer
  const showPreviewCommand = vscode.commands.registerCommand(
    'salesforce-metadata.showVisualizer',
    async () => {
      const activeEditor = vscode.window.activeTextEditor;
      if (activeEditor && previewManager.isSalesforceObjectFile(activeEditor.document)) {
        // Ensure document is in ViewColumn.One
        await vscode.window.showTextDocument(activeEditor.document, {
          viewColumn: vscode.ViewColumn.One,
          preserveFocus: false,
          preview: false
        });
        await previewManager.showPreview(activeEditor.document.uri, context.extensionUri);
      } else {
        vscode.window.showInformationMessage(
          'Please open a .object-meta.xml file to view the metadata visualizer'
        );
      }
    }
  );

  // Auto-show preview when opening .object-meta.xml files
  const onDidOpenTextDocument = vscode.workspace.onDidOpenTextDocument(
    async (document: vscode.TextDocument) => {
      if (previewManager.isSalesforceObjectFile(document)) {
        // Show the document in ViewColumn.One (main editor) first
        await vscode.window.showTextDocument(document, {
          viewColumn: vscode.ViewColumn.One,
          preserveFocus: false,
          preview: false
        });
        // Then show the preview in ViewColumn.Two (right side)
        await previewManager.showPreview(document.uri, context.extensionUri);
      }
    }
  );

  // Update highlight when switching between object files
  const onDidChangeActiveTextEditor = vscode.window.onDidChangeActiveTextEditor(
    async (editor: vscode.TextEditor | undefined) => {
      if (editor) {
        if (previewManager.isSalesforceObjectFile(editor.document)) {
          // Ensure the document is in ViewColumn.One
          if (editor.viewColumn !== vscode.ViewColumn.One) {
            await vscode.window.showTextDocument(editor.document, {
              viewColumn: vscode.ViewColumn.One,
              preserveFocus: false,
              preview: false
            });
          }
          await previewManager.updateHighlight(editor.document.uri, context.extensionUri);
        } else {
          // Show unsupported message if a non-Salesforce file is opened
          // (only if the preview panel is already open)
          previewManager.showUnsupported();
        }
      }
    }
  );

  // Refresh preview when files change
  const onDidSaveTextDocument = vscode.workspace.onDidSaveTextDocument(
    async (document: vscode.TextDocument) => {
      if (previewManager.isSalesforceObjectFile(document)) {
        await previewManager.refreshPreview(context.extensionUri);
      }
    }
  );

  // Auto-show preview for already open document on activation
  const activeEditor = vscode.window.activeTextEditor;
  if (activeEditor && previewManager.isSalesforceObjectFile(activeEditor.document)) {
    // Ensure document is in ViewColumn.One
    vscode.window.showTextDocument(activeEditor.document, {
      viewColumn: vscode.ViewColumn.One,
      preserveFocus: false,
      preview: false
    }).then(() => {
      previewManager.showPreview(activeEditor.document.uri, context.extensionUri);
    });
  }

  // Add all disposables to context
  context.subscriptions.push(
    showPreviewCommand,
    onDidOpenTextDocument,
    onDidChangeActiveTextEditor,
    onDidSaveTextDocument
  );
}

export function deactivate() {
  console.log('Salesforce Metadata Visualizer extension is now deactivated');
}

