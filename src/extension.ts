import * as vscode from 'vscode';
import { PreviewManager } from './preview/PreviewManager';

let previewManager: PreviewManager;

export function activate(context: vscode.ExtensionContext) {
  console.log('========================================');
  console.log('🚀 Salesforce Metadata Visualizer extension is now active');
  console.log('📅 Activation time:', new Date().toISOString());
  console.log('========================================');

  // Initialize preview manager with context
  previewManager = new PreviewManager(context);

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

  // Register command to reveal workspace storage (for debugging)
  const revealStorageCommand = vscode.commands.registerCommand(
    'salesforce-metadata.revealStorage',
    async () => {
      const storagePath = context.storageUri?.fsPath || context.globalStorageUri.fsPath;
      
      if (storagePath) {
        vscode.window.showInformationMessage(
          `Workspace Storage: ${storagePath}`,
          'Open in Finder/Explorer',
          'Copy Path'
        ).then(selection => {
          if (selection === 'Open in Finder/Explorer') {
            vscode.env.openExternal(vscode.Uri.file(storagePath));
          } else if (selection === 'Copy Path') {
            vscode.env.clipboard.writeText(storagePath);
            vscode.window.showInformationMessage('Path copied to clipboard');
          }
        });
      } else {
        vscode.window.showErrorMessage('Workspace storage not available');
      }
    }
  );

  // Update preview when switching between supported files (also handles initial open)
  const onDidChangeActiveTextEditor = vscode.window.onDidChangeActiveTextEditor(
    async (editor: vscode.TextEditor | undefined) => {
      console.log('🔍 onDidChangeActiveTextEditor event fired, editor:', editor ? 'EXISTS' : 'UNDEFINED');
      if (editor) {
        console.log('🔍 Editor file:', editor.document.fileName);
        const isSupported = previewManager.isSupportedFile(editor.document.fileName);
        console.log('🔍 isSupportedFile result:', isSupported);
        
        if (isSupported) {
          console.log('🔍 onDidChangeActiveTextEditor - file:', editor.document.fileName);
          
          // Ensure the document is in ViewColumn.One
          if (editor.viewColumn !== vscode.ViewColumn.One) {
            await vscode.window.showTextDocument(editor.document, {
              viewColumn: vscode.ViewColumn.One,
              preserveFocus: false,
              preview: false
            });
          }
          
          // Check file type and handle accordingly
          if (previewManager.isLwcFile(editor.document.fileName)) {
            // LWC file - show LWC preview
            console.log('🔍 Switching to LWC file, showing LWC preview');
            await previewManager.showPreview(editor.document.uri, context.extensionUri);
          } else if (previewManager.isSalesforceFlowFile(editor.document.fileName) || 
                     previewManager.isSalesforceFlexipageFile(editor.document.fileName)) {
            // Flow or FlexiPage file - show preview
            console.log('🔍 Switching to Flow/FlexiPage file, showing preview');
            await previewManager.showPreview(editor.document.uri, context.extensionUri);
          } else {
            // Object file - update highlight
            console.log('🔍 Switching to Object file, updating highlight');
            await previewManager.updateHighlight(editor.document.uri, context.extensionUri);
          }
        } else {
          // Show unsupported message if a non-Salesforce file is opened
          // (only if the preview panel is already open)
          console.log('🔍 Unsupported file type');
          previewManager.showUnsupported();
        }
      }
    }
  );

  // Refresh preview when files change
  const onDidSaveTextDocument = vscode.workspace.onDidSaveTextDocument(
    async (document: vscode.TextDocument) => {
      if (previewManager.isSupportedFile(document.fileName)) {
        console.log('🔍 onDidSaveTextDocument - file:', document.fileName);
        
        // For LWC, flows, and flexipages, refresh by showing preview again; for objects, refresh
        if (previewManager.isLwcFile(document.fileName) ||
            previewManager.isSalesforceFlowFile(document.fileName) || 
            previewManager.isSalesforceFlexipageFile(document.fileName)) {
          console.log('🔍 Refreshing LWC/Flow/FlexiPage preview');
          await previewManager.showPreview(document.uri, context.extensionUri);
        } else {
          console.log('🔍 Refreshing Object preview');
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
    revealStorageCommand,
    onDidChangeActiveTextEditor,
    onDidSaveTextDocument
  );
}

export function deactivate() {
  console.log('Salesforce Metadata Visualizer extension is now deactivated');
  
  // Cleanup resources
  if (previewManager) {
    previewManager.dispose();
  }
}

