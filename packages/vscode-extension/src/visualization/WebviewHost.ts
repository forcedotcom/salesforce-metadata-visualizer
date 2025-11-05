/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import * as vscode from 'vscode';
import { Logger } from 'salesforce-metadata-visualizer-core';

/**
 * Generic webview container for plugin visualizations
 * No metadata-specific logic - pure hosting
 * Uses singleton pattern - one panel for all visualizations
 */
export class WebviewHost {
  private static currentInstance: WebviewHost | undefined;
  private panel: vscode.WebviewPanel;
  private logger: Logger;
  private disposables: vscode.Disposable[] = [];

  private constructor(panel: vscode.WebviewPanel) {
    this.panel = panel;
    this.logger = new Logger('WebviewHost');

    // Handle panel disposal
    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);

    this.logger.info('WebviewHost created');
  }

  /**
   * Create or get existing webview host (singleton - reuses same panel)
   */
  public static createOrShow(
    extensionUri: vscode.Uri,
    _filePath: string,
    viewColumn: vscode.ViewColumn = vscode.ViewColumn.Beside,
    panelOptions?: vscode.WebviewPanelOptions
  ): WebviewHost {
    // If we already have a panel, reveal it and reuse it
    if (WebviewHost.currentInstance) {
      WebviewHost.currentInstance.panel.reveal(viewColumn, true);
      return WebviewHost.currentInstance;
    }

    // Create new panel with specified view column
    const panel = vscode.window.createWebviewPanel(
      'salesforceMetadataVisualizer',
      '🔷 Metadata Visualizer',
      { viewColumn, preserveFocus: true },
      {
        enableScripts: true,
        retainContextWhenHidden: panelOptions?.retainContextWhenHidden ?? true,
        localResourceRoots: [extensionUri],
        ...panelOptions,
      }
    );

    WebviewHost.currentInstance = new WebviewHost(panel);
    return WebviewHost.currentInstance;
  }

  /**
   * Create WebviewHost from an existing webview panel (for CustomTextEditor)
   * This doesn't use the singleton pattern since the panel is externally managed
   */
  public static fromExisting(
    panel: vscode.WebviewPanel,
    extensionUri: vscode.Uri,
    _filePath: string
  ): WebviewHost {
    // Configure webview options
    panel.webview.options = {
      enableScripts: true,
      localResourceRoots: [extensionUri],
    };

    // Create a new instance WITHOUT setting it as currentInstance
    // This allows the custom editor to manage its own panel lifecycle
    return new WebviewHost(panel);
  }

  /**
   * Get current instance (if exists)
   */
  public static get currentPanel(): WebviewHost | undefined {
    return WebviewHost.currentInstance;
  }

  /**
   * Show HTML content from a plugin
   */
  public showContent(pluginId: string, html: string): void {
    this.logger.debug(`Showing content for plugin: ${pluginId}`);
    this.panel.webview.html = html;
    this.panel.title = `🔷 ${pluginId}`;
  }

  /**
   * Show loading state
   */
  public showLoading(message: string = 'Loading visualization...'): void {
    this.panel.webview.html = this.getLoadingHTML(message);
  }

  /**
   * Show error message
   */
  public showError(error: string): void {
    this.logger.error('Showing error:', error);
    this.panel.webview.html = this.getErrorHTML(error);
  }

  /**
   * Show unsupported file message
   */
  public showUnsupported(): void {
    this.panel.webview.html = this.getUnsupportedHTML();
  }

  /**
   * Register message handler
   */
  public onDidReceiveMessage(handler: (message: any) => Promise<void> | void): vscode.Disposable {
    const disposable = this.panel.webview.onDidReceiveMessage(
      async (message) => {
        try {
          await handler(message);
        } catch (error) {
          this.logger.error('Error handling message:', error);
        }
      },
      null,
      this.disposables
    );
    return disposable;
  }

  /**
   * Post message to webview
   */
  public postMessage(message: any): Thenable<boolean> {
    return this.panel.webview.postMessage(message);
  }

  /**
   * Get the underlying panel (for plugin access)
   */
  public getPanel(): vscode.WebviewPanel {
    return this.panel;
  }

  /**
   * Dispose the panel
   */
  public dispose(): void {
    WebviewHost.currentInstance = undefined;

    // Dispose all subscriptions
    this.panel.dispose();

    while (this.disposables.length) {
      const disposable = this.disposables.pop();
      if (disposable) {
        disposable.dispose();
      }
    }

    this.logger.info('WebviewHost disposed');
  }

  /**
   * Generate loading HTML
   */
  private getLoadingHTML(message: string): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Loading...</title>
        <style>
          body {
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
            margin: 0;
            background: var(--vscode-editor-background);
            color: var(--vscode-editor-foreground);
            font-family: var(--vscode-font-family);
          }
          .loading-container {
            text-align: center;
          }
          .spinner {
            width: 50px;
            height: 50px;
            border: 4px solid var(--vscode-button-background);
            border-top-color: transparent;
            border-radius: 50%;
            animation: spin 1s linear infinite;
            margin: 0 auto 20px;
          }
          @keyframes spin {
            to { transform: rotate(360deg); }
          }
          .message {
            font-size: 14px;
            opacity: 0.8;
          }
        </style>
      </head>
      <body>
        <div class="loading-container">
          <div class="spinner"></div>
          <div class="message">${message}</div>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Generate error HTML
   */
  private getErrorHTML(error: string): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Error</title>
        <style>
          body {
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
            margin: 0;
            background: var(--vscode-editor-background);
            color: var(--vscode-editor-foreground);
            font-family: var(--vscode-font-family);
            padding: 20px;
          }
          .error-container {
            max-width: 600px;
            text-align: center;
          }
          .error-icon {
            font-size: 48px;
            margin-bottom: 20px;
          }
          .error-title {
            font-size: 18px;
            font-weight: 600;
            margin-bottom: 10px;
            color: var(--vscode-errorForeground);
          }
          .error-message {
            font-size: 14px;
            line-height: 1.5;
            opacity: 0.9;
            word-wrap: break-word;
          }
        </style>
      </head>
      <body>
        <div class="error-container">
          <div class="error-icon">❌</div>
          <div class="error-title">Visualization Error</div>
          <div class="error-message">${this.escapeHtml(error)}</div>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Generate unsupported file HTML
   */
  private getUnsupportedHTML(): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Unsupported File</title>
        <style>
          body {
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
            margin: 0;
            background: var(--vscode-editor-background);
            color: var(--vscode-editor-foreground);
            font-family: var(--vscode-font-family);
            padding: 20px;
          }
          .message-container {
            max-width: 500px;
            text-align: center;
          }
          .icon {
            font-size: 48px;
            margin-bottom: 20px;
          }
          .title {
            font-size: 18px;
            font-weight: 600;
            margin-bottom: 10px;
          }
          .message {
            font-size: 14px;
            line-height: 1.5;
            opacity: 0.8;
          }
        </style>
      </head>
      <body>
        <div class="message-container">
          <div class="icon">ℹ️</div>
          <div class="title">Unsupported File Type</div>
          <div class="message">
            No visualizer plugin is available for this file type.
            <br><br>
            Supported file types include:
            <br>
            • .object-meta.xml (Objects)
            <br>
            • .flow-meta.xml (Flows)
            <br>
            • .flexipage-meta.xml (Lightning Pages)
            <br>
            • .permissionset-meta.xml (Permission Sets)
          </div>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Escape HTML special characters
   */
  private escapeHtml(text: string): string {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    };
    return text.replace(/[&<>"']/g, (m) => map[m]);
  }
}
