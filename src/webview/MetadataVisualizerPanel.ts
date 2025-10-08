import * as vscode from 'vscode';
import { SalesforceObject } from '../parser/ObjectParser';
import { ERDPanel } from './ERDPanel';

// Forward declaration to avoid circular dependency
interface IPreviewManager {
  handleWebviewMessage(message: any): Promise<void>;
}

/**
 * Main panel for visualizing Salesforce metadata
 * Supports multiple visualization types (ERD, flows, validation rules, etc.)
 */
export class MetadataVisualizerPanel {
  public static currentPanel: MetadataVisualizerPanel | undefined;
  private readonly _panel: vscode.WebviewPanel;
  private readonly _erdPanel: ERDPanel;
  private _disposables: vscode.Disposable[] = [];
  private _previewManager?: IPreviewManager;

  private constructor(panel: vscode.WebviewPanel, previewManager?: IPreviewManager) {
    this._panel = panel;
    this._erdPanel = new ERDPanel();
    this._previewManager = previewManager;

    // Handle panel disposal
    this._panel.onDidDispose(() => this.dispose(), null, this._disposables);

    // Handle messages from webview
    this._panel.webview.onDidReceiveMessage(
      async (message) => {
        if (this._previewManager) {
          await this._previewManager.handleWebviewMessage(message);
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
  public static createOrShow(extensionUri: vscode.Uri, previewManager?: IPreviewManager): MetadataVisualizerPanel {
    // Always use ViewColumn.Two for the visualizer - treats it as a separate section
    const column = vscode.ViewColumn.Two;

    // If we already have a panel, reveal it without stealing focus
    if (MetadataVisualizerPanel.currentPanel) {
      // Use preserveFocus: true to prevent the panel from being selected
      MetadataVisualizerPanel.currentPanel._panel.reveal(column, true);
      // Update the preview manager reference
      if (previewManager) {
        MetadataVisualizerPanel.currentPanel._previewManager = previewManager;
      }
      return MetadataVisualizerPanel.currentPanel;
    }

    // Create a new panel in ViewColumn.Two (right side)
    // This ensures it's always in a separate section from the main editor (ViewColumn.One)
    const panel = vscode.window.createWebviewPanel(
      'salesforceMetadataVisualizer',
      '🔷 Metadata Visualizer',
      { viewColumn: column, preserveFocus: true },
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [extensionUri]
      }
    );

    MetadataVisualizerPanel.currentPanel = new MetadataVisualizerPanel(panel, previewManager);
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

  /**
   * Post a message to the webview
   */
  public postMessage(message: any): void {
    this._panel.webview.postMessage(message);
  }

  public dispose(): void {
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

