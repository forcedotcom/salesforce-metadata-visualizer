import * as vscode from 'vscode';

/**
 * Base class for custom readonly editors for Salesforce metadata types.
 * 
 * This abstract class provides common functionality for custom editors:
 * - Document lifecycle management (open/close)
 * - File system watching and auto-refresh
 * - Webview rendering pipeline
 * 
 * Subclasses need only implement:
 * - viewType: unique identifier for the editor
 * - filenameGlob: pattern to match files (e.g., "**\/*.object-meta.xml")
 * - parse(uri): convert file to typed model
 * - render(model, webview): generate HTML from model
 * 
 * @template TModel The type of the parsed metadata model
 */
export abstract class BaseReadonlyCustomEditorProvider<TModel> implements vscode.CustomReadonlyEditorProvider<vscode.CustomDocument> {
  
  /**
   * Unique identifier for this custom editor type.
   * Must match the viewType in package.json contributions.
   */
  abstract readonly viewType: string;

  /**
   * Glob pattern to watch for file changes.
   * Example: "**\/*.object-meta.xml"
   */
  abstract readonly filenameGlob: string;

  /**
   * Parse a metadata file into a typed model.
   * @param uri The URI of the file to parse
   * @returns Promise resolving to the parsed model, or null if parsing fails
   */
  protected abstract parse(uri: vscode.Uri): Promise<TModel | null>;

  /**
   * Render the model as HTML for the webview.
   * @param model The parsed model to render
   * @param webview The webview instance (for resource URIs, CSP, etc.)
   * @returns HTML string to display in the webview
   */
  protected abstract render(model: TModel | null, webview: vscode.Webview): string;

  constructor(protected readonly context: vscode.ExtensionContext) {}

  /**
   * Called when a custom document is opened.
   * For readonly editors, this is minimal - just track the URI.
   */
  async openCustomDocument(uri: vscode.Uri): Promise<vscode.CustomDocument> {
    return {
      uri,
      dispose: () => {
        // Cleanup if needed
      }
    };
  }

  /**
   * Called to set up the webview for the custom editor.
   * This method:
   * - Configures webview options (scripts, etc.)
   * - Performs initial render
   * - Sets up file watchers for auto-refresh
   * - Handles cleanup on dispose
   */
  async resolveCustomEditor(
    document: vscode.CustomDocument,
    webviewPanel: vscode.WebviewPanel
  ): Promise<void> {
    // Enable scripts and other options
    webviewPanel.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.context.extensionUri]
    };

    // Note: VS Code custom editors always display the filename in the tab title.
    // This is by design and cannot be overridden. The displayName in package.json
    // appears in the "Open With..." menu, but the tab always shows the filename.
    // This is a known limitation tracked in VS Code issue #105299:
    // https://github.com/microsoft/vscode/issues/105299
    // See also: https://code.visualstudio.com/api/extension-guides/custom-editors
    webviewPanel.title = "Metadata Visualizer";

    // Render function
    const render = async () => {
      try {
        const model = await this.parse(document.uri);
        webviewPanel.webview.html = this.render(model, webviewPanel.webview);
      } catch (error) {
        console.error(`Error rendering ${document.uri.fsPath}:`, error);
        webviewPanel.webview.html = this.renderError(
          `Failed to render ${document.uri.fsPath}`,
          error
        );
      }
    };

    // Initial render
    await render();

    // Set up message handling from webview
    const messageSubscription = webviewPanel.webview.onDidReceiveMessage(
      async (message) => {
        await this.handleMessage(message, document, webviewPanel);
      }
    );

    // Set up file system watcher for this metadata type
    const workspaceFolder = vscode.workspace.getWorkspaceFolder(document.uri);
    const pattern = new vscode.RelativePattern(
      workspaceFolder ?? document.uri,
      this.filenameGlob
    );

    const watcher = vscode.workspace.createFileSystemWatcher(pattern);

    // Debounced rerender to avoid excessive updates
    let renderTimeout: NodeJS.Timeout | undefined;
    const debouncedRender = () => {
      if (renderTimeout) {
        clearTimeout(renderTimeout);
      }
      renderTimeout = setTimeout(() => {
        render().catch(error => {
          console.error('Error during debounced render:', error);
        });
      }, 300); // 300ms debounce
    };

    // Watch for changes
    const changeSubscription = watcher.onDidChange(() => debouncedRender());
    const createSubscription = watcher.onDidCreate(() => debouncedRender());
    const deleteSubscription = watcher.onDidDelete(() => debouncedRender());

    // Cleanup when webview is disposed
    webviewPanel.onDidDispose(() => {
      messageSubscription.dispose();
      watcher.dispose();
      changeSubscription.dispose();
      createSubscription.dispose();
      deleteSubscription.dispose();
      if (renderTimeout) {
        clearTimeout(renderTimeout);
      }
    });
  }

  /**
   * Handle messages received from the webview.
   * Subclasses can override to handle custom messages.
   * 
   * @param message The message received from the webview
   * @param document The custom document
   * @param webviewPanel The webview panel
   */
  protected async handleMessage(
    message: any,
    document: vscode.CustomDocument,
    webviewPanel: vscode.WebviewPanel
  ): Promise<void> {
    switch (message.type) {
      case 'object.openFile':
        await this.handleOpenFile(message.filePath, message.objectName, document, webviewPanel);
        break;
      default:
        console.log('Unknown message type:', message.type);
    }
  }

  /**
   * Handle opening a file in the editor.
   * This is called when the user clicks on an object in the visualization.
   * 
   * @param filePath Path to the object file
   * @param objectName Name of the object
   * @param currentDocument The current document being viewed
   * @param webviewPanel The current webview panel
   */
  private async handleOpenFile(
    filePath: string, 
    objectName: string,
    currentDocument: vscode.CustomDocument,
    webviewPanel: vscode.WebviewPanel
  ): Promise<void> {
    try {
      const fileUri = vscode.Uri.file(filePath);
      
      // Check if we're already viewing this file
      if (currentDocument.uri.fsPath === fileUri.fsPath) {
        console.log('📂 Already viewing this object:', objectName, '- no action needed');
        // Already viewing this file - do nothing
        // This allows the webview's side panel to stay open
        return;
      }
      
      console.log('📂 Opening different file for object:', objectName, '→', filePath);
      console.log('   Current:', currentDocument.uri.fsPath);
      console.log('   Target:', fileUri.fsPath);
      
      const targetColumn = webviewPanel.viewColumn;
      
      // Send message to webview to show transition overlay
      webviewPanel.webview.postMessage({
        type: 'prepareTransition',
        nextObject: objectName
      });
      
      // Brief delay to let the overlay animation show (improves perceived performance)
      await new Promise(resolve => setTimeout(resolve, 200));
      
      // Close the current webview panel to ensure the new file replaces it
      // We must do this BEFORE opening the new file to prevent multiple tabs
      webviewPanel.dispose();
      
      // Open the new document in the custom editor
      // This will open in the same column since we closed the previous one
      await vscode.commands.executeCommand('vscode.openWith', fileUri, this.viewType, {
        viewColumn: targetColumn,
        preview: false,
        preserveFocus: false
      });
      
      console.log('✅ File opened successfully');
    } catch (error) {
      console.error('❌ Error opening file:', error);
      vscode.window.showErrorMessage(
        `Failed to open file: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Generate error HTML when rendering fails.
   * Subclasses can override to provide custom error UI.
   */
  protected renderError(message: string, error: unknown): string {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorStack = error instanceof Error ? error.stack : '';
    
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Error</title>
        <style>
          body {
            font-family: var(--vscode-font-family);
            color: var(--vscode-foreground);
            background-color: var(--vscode-editor-background);
            padding: 20px;
            line-height: 1.6;
          }
          .error-container {
            max-width: 800px;
            margin: 0 auto;
            background-color: var(--vscode-editorWidget-background);
            border: 1px solid var(--vscode-editorWidget-border);
            border-radius: 4px;
            padding: 20px;
          }
          h1 {
            color: var(--vscode-errorForeground);
            margin-top: 0;
          }
          .error-message {
            background-color: var(--vscode-inputValidation-errorBackground);
            border: 1px solid var(--vscode-inputValidation-errorBorder);
            padding: 12px;
            border-radius: 4px;
            margin: 16px 0;
          }
          .error-details {
            font-family: var(--vscode-editor-font-family);
            font-size: var(--vscode-editor-font-size);
            background-color: var(--vscode-textCodeBlock-background);
            padding: 12px;
            border-radius: 4px;
            overflow-x: auto;
            white-space: pre-wrap;
            word-wrap: break-word;
          }
        </style>
      </head>
      <body>
        <div class="error-container">
          <h1>⚠️ Rendering Error</h1>
          <p>${this.escapeHtml(message)}</p>
          <div class="error-message">
            <strong>Error:</strong> ${this.escapeHtml(errorMessage)}
          </div>
          ${errorStack ? `
            <details>
              <summary><strong>Stack Trace</strong></summary>
              <div class="error-details">${this.escapeHtml(errorStack)}</div>
            </details>
          ` : ''}
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Escape HTML to prevent XSS
   */
  protected escapeHtml(unsafe: string): string {
    return unsafe
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}

