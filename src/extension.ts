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
      if (activeEditor && previewManager.isSupportedFile(activeEditor.document.fileName)) {
        // Ensure document is in ViewColumn.One
        await vscode.window.showTextDocument(activeEditor.document, {
          viewColumn: vscode.ViewColumn.One,
          preserveFocus: false,
          preview: false
        });
        await previewManager.showPreview(activeEditor.document.uri, context.extensionUri);
      } else {
        vscode.window.showInformationMessage(
          'Please open a .object-meta.xml, .flow-meta.xml, or .flexipage-meta.xml file to view the metadata visualizer'
        );
      }
    }
  );

  // Auto-show preview when opening .object-meta.xml or .flow-meta.xml files
  const onDidOpenTextDocument = vscode.workspace.onDidOpenTextDocument(
    async (document: vscode.TextDocument) => {
      if (previewManager.isSupportedFile(document.fileName)) {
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

  // Update preview when switching between supported files
  const onDidChangeActiveTextEditor = vscode.window.onDidChangeActiveTextEditor(
    async (editor: vscode.TextEditor | undefined) => {
      if (editor) {
        if (previewManager.isSupportedFile(editor.document.fileName)) {
          // Ensure the document is in ViewColumn.One
          if (editor.viewColumn !== vscode.ViewColumn.One) {
            await vscode.window.showTextDocument(editor.document, {
              viewColumn: vscode.ViewColumn.One,
              preserveFocus: false,
              preview: false
            });
          }
          // If it's a flow or flexipage file, show preview; if object, update highlight
          if (previewManager.isSalesforceFlowFile(editor.document.fileName) || previewManager.isSalesforceFlexipageFile(editor.document.fileName)) {
            await previewManager.showPreview(editor.document.uri, context.extensionUri);
          } else {
            await previewManager.updateHighlight(editor.document.uri, context.extensionUri);
          }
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
      if (previewManager.isSupportedFile(document.fileName)) {
        // For flows and flexipages, refresh by showing preview again; for objects, refresh
        if (previewManager.isSalesforceFlowFile(document.fileName) || previewManager.isSalesforceFlexipageFile(document.fileName)) {
          await previewManager.showPreview(document.uri, context.extensionUri);
        } else {
          await previewManager.refreshPreview(context.extensionUri);
        }
      }
    }
  );

  // Auto-show preview for already open document on activation
  const activeEditor = vscode.window.activeTextEditor;
  if (activeEditor && previewManager.isSupportedFile(activeEditor.document.fileName)) {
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

