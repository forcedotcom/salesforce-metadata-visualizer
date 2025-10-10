import * as vscode from 'vscode';
import * as fs from 'fs';
import { SalesforceObject } from '../parser/ObjectParser';
import { ERDPanel } from './ERDPanel';
import { PermissionSet } from '../parser/PermissionSetParser';
import { PermissionSetPanel } from './PermissionSetPanel';
import { PermissionSetWriter } from '../writer/PermissionSetWriter';

/**
 * Main panel for visualizing Salesforce metadata
 * Supports multiple visualization types (ERD, flows, validation rules, etc.)
 */
export class MetadataVisualizerPanel {
  public static currentPanel: MetadataVisualizerPanel | undefined;
  private static readonly PANEL_VIEW_TYPE = 'salesforceMetadataVisualizer';
  private readonly _panel: vscode.WebviewPanel;
  private readonly _erdPanel: ERDPanel;
  private readonly _permissionSetPanel: PermissionSetPanel;
  private _disposables: vscode.Disposable[] = [];

  private constructor(panel: vscode.WebviewPanel) {
    this._panel = panel;
    this._erdPanel = new ERDPanel();
    this._permissionSetPanel = new PermissionSetPanel();

    // Handle panel disposal
    this._panel.onDidDispose(() => this.dispose(), null, this._disposables);

    // Handle messages from the webview
    this._panel.webview.onDidReceiveMessage(
      async (message) => {
        switch (message.type) {
          case 'savePermissionSet':
            await this.handleSavePermissionSet(message.data, message.filePath);
            break;
        }
      },
      null,
      this._disposables
    );
  }

  /**
   * Create or show the metadata visualizer panel
   * Always opens in ViewColumn.Two (right side) as a separate section
   */
  public static createOrShow(extensionUri: vscode.Uri): MetadataVisualizerPanel {
    console.log('🔷 createOrShow called, currentPanel exists:', !!MetadataVisualizerPanel.currentPanel);
    
    // If we already have a panel, just reveal it (don't move it)
    if (MetadataVisualizerPanel.currentPanel) {
      console.log('🔷 Reusing existing panel, revealing it');
      // Reveal the panel in its current location without changing focus
      MetadataVisualizerPanel.currentPanel._panel.reveal(undefined, true);
      return MetadataVisualizerPanel.currentPanel;
    }

    console.log('🔷 Creating new panel');
    // Create a new panel in ViewColumn.Two (right side)
    // Use ViewColumn.Beside to open beside the active editor
    const panel = vscode.window.createWebviewPanel(
      'salesforceMetadataVisualizer',
      '🔷 Metadata Visualizer',
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [extensionUri]
      }
    );

    MetadataVisualizerPanel.currentPanel = new MetadataVisualizerPanel(panel);
    console.log('🔷 New panel created and set as currentPanel');
    return MetadataVisualizerPanel.currentPanel;
  }

  /**
   * Show ERD diagram for Salesforce objects
   */
  public showERD(objects: SalesforceObject[], highlightedObject?: string): void {
    const html = this._erdPanel.generateERDView(objects, highlightedObject);
    this._panel.webview.html = html;
  }

  /**
   * Show loading state
   */
  public showLoading(): void {
    this._panel.webview.html = this.getLoadingHTML();
  }

  /**
   * Show error message
   */
  public showError(message: string): void {
    this._panel.webview.html = this.getErrorHTML(message);
  }

  /**
   * Show empty state (no objects found)
   */
  public showEmpty(): void {
    this._panel.webview.html = this.getEmptyHTML();
  }

  /**
   * Show unsupported file type message
   */
  public showUnsupported(): void {
    this._panel.webview.html = this.getUnsupportedHTML();
  }

  /**
   * Show flow diagram
   */
  public showFlowDiagram(flowHTML: string): void {
    this._panel.webview.html = flowHTML;
  }

  /**
   * Show FlexiPage preview
   */
  public showFlexipage(flexiHTML: string): void {
    this._panel.webview.html = flexiHTML;
  }

  /**
   * Show LWC interactive preview
   */
  public showLwcPreview(previewUrl: string, componentName: string): void {
    this._panel.title = `⚡ ${componentName} - LWC Preview`;
    this._panel.webview.html = this.getLwcPreviewHTML(previewUrl, componentName);
  }

  /**
   * Show Permission Set visualization
   */
  public showPermissionSet(permSet: PermissionSet, filePath?: string): void {
    // Keep the original panel title "Metadata Visualizer" like other metadata types
    const html = this._permissionSetPanel.generatePermissionSetView(permSet, filePath);
    this._panel.webview.html = html;
  }

  /**
   * Show generic visualization (for plugin framework)
   */
  public showVisualization(pluginId: string, html: string): void {
    this._panel.webview.html = html;
  }

  /**
   * Get the underlying webview panel
   */
  public getPanel(): vscode.WebviewPanel {
    return this._panel;
  }

  /**
   * Register a message handler for webview messages
   */
  public onDidReceiveMessage(handler: (message: any) => void): vscode.Disposable {
    return this._panel.webview.onDidReceiveMessage(handler, null, this._disposables);
  }

  /**
   * Post a message to the webview
   */
  public postMessage(message: any): void {
    this._panel.webview.postMessage(message);
  }

  /**
   * Handle saving permission set changes
   */
  private async handleSavePermissionSet(permSetData: PermissionSet, filePath: string): Promise<void> {
    try {
      if (!filePath) {
        throw new Error('File path is required to save changes');
      }

      // Convert permission set data to XML
      const writer = new PermissionSetWriter();
      const xml = writer.generateXML(permSetData);

      // Write to file
      fs.writeFileSync(filePath, xml, 'utf-8');

      // Send success message to webview
      this._panel.webview.postMessage({
        type: 'saveDone'
      });

      // Show success notification
      vscode.window.showInformationMessage('✅ Permission Set saved successfully!');

      console.log('Permission set saved to:', filePath);
    } catch (error) {
      console.error('Error saving permission set:', error);
      
      // Send error message to webview
      this._panel.webview.postMessage({
        type: 'saveError',
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      // Show error notification
      vscode.window.showErrorMessage(`Failed to save Permission Set: ${error instanceof Error ? error.message : error}`);
    }
  }

  private getLoadingHTML(): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Loading...</title>
        <style>
          body {
            margin: 0;
            padding: 0;
            background-color: #1e1e1e;
            color: #d4d4d4;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
          }
          .loading {
            text-align: center;
          }
          .spinner {
            border: 4px solid #333;
            border-top: 4px solid #4fc3f7;
            border-radius: 50%;
            width: 50px;
            height: 50px;
            animation: spin 1s linear infinite;
            margin: 0 auto 20px;
          }
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        </style>
      </head>
      <body>
        <div class="loading">
          <div class="spinner"></div>
          <p>Loading Salesforce Metadata...</p>
        </div>
      </body>
      </html>
    `;
  }

  private getErrorHTML(message: string): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Error</title>
        <style>
          body {
            margin: 0;
            padding: 20px;
            background-color: #1e1e1e;
            color: #d4d4d4;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          }
          .error {
            background-color: #5c2d2d;
            border-left: 4px solid #f44336;
            padding: 20px;
            border-radius: 4px;
            margin: 20px;
          }
          .error h2 {
            margin-top: 0;
            color: #f44336;
          }
        </style>
      </head>
      <body>
        <div class="error">
          <h2>❌ Error</h2>
          <p>${message}</p>
        </div>
      </body>
      </html>
    `;
  }

  private getEmptyHTML(): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>No Objects Found</title>
        <style>
          body {
            margin: 0;
            padding: 0;
            background-color: #1e1e1e;
            color: #d4d4d4;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
          }
          .empty {
            text-align: center;
            max-width: 500px;
            padding: 20px;
          }
          .empty h2 {
            color: #9e9e9e;
            margin-bottom: 10px;
          }
          .empty p {
            color: #757575;
            line-height: 1.6;
          }
          .icon {
            font-size: 64px;
            margin-bottom: 20px;
          }
        </style>
      </head>
      <body>
        <div class="empty">
          <div class="icon">📊</div>
          <h2>No Salesforce Objects Found</h2>
          <p>No <code>.object-meta.xml</code> files were found in your workspace.</p>
          <p>Make sure you have Salesforce custom object files in your project.</p>
        </div>
      </body>
      </html>
    `;
  }

  private getUnsupportedHTML(): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Preview Not Supported</title>
        <style>
          body {
            margin: 0;
            padding: 0;
            background-color: #1e1e1e;
            color: #d4d4d4;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
          }
          .unsupported {
            text-align: center;
            max-width: 500px;
            padding: 20px;
          }
          .unsupported h2 {
            color: #ffb74d;
            margin-bottom: 15px;
          }
          .unsupported p {
            color: #9e9e9e;
            line-height: 1.6;
            margin-bottom: 10px;
          }
          .unsupported code {
            background-color: #2d2d2d;
            padding: 2px 6px;
            border-radius: 3px;
            color: #4fc3f7;
          }
          .icon {
            font-size: 64px;
            margin-bottom: 20px;
          }
        </style>
      </head>
      <body>
        <div class="unsupported">
          <div class="icon">⚠️</div>
          <h2>Preview is not supported yet</h2>
          <p>The Salesforce Metadata Visualizer does not support this metadata.</p>
        </div>
      </body>
      </html>
    `;
  }

  private getLwcPreviewHTML(previewUrl: string, componentName: string): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>LWC Preview - ${componentName}</title>
        <style>
          body {
            margin: 0;
            padding: 0;
            background-color: #ffffff;
            height: 100vh;
            overflow: hidden;
          }
          iframe {
            width: 100%;
            height: 100%;
            border: none;
            display: block;
          }
        </style>
      </head>
      <body>
        <iframe id="preview-frame" src="${previewUrl}" title="LWC Preview"></iframe>
        <script>
          // Auto-reload on file changes
          const vscode = acquireVsCodeApi();
          window.addEventListener('message', (event) => {
            const message = event.data;
            if (message.type === 'reload') {
              document.getElementById('preview-frame').contentWindow.location.reload();
            }
          });
        </script>
      </body>
      </html>
    `;
  }

  public dispose(): void {
    console.log('🔷 Disposing panel, clearing currentPanel');
    MetadataVisualizerPanel.currentPanel = undefined;

    // Clean up resources
    this._panel.dispose();

    while (this._disposables.length) {
      const disposable = this._disposables.pop();
      if (disposable) {
        disposable.dispose();
      }
    }
  }
}

