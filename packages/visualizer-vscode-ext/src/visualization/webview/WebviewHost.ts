/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import * as vscode from 'vscode';
import { Logger } from '@salesforce/metadata-visualizer-core';
import { LoadingTemplate } from './templates/LoadingTemplate';
import { ErrorTemplate } from './templates/ErrorTemplate';
import { UnsupportedTemplate } from './templates/UnsupportedTemplate';

/**
 * Generic webview container for plugin visualizations
 * Uses singleton pattern - one panel for all visualizations
 *
 * Responsibilities:
 * - Panel lifecycle management (create, reveal, dispose)
 * - Singleton pattern enforcement
 * - Content rendering (delegates to templates)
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
      'salesforceVisualizer',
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
   * Create WebviewHost from an existing webview panel (for CustomTextEditor in Easy Mode)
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
   * Show loading state with spinner
   */
  public showLoading(message: string = 'Loading visualization...'): void {
    this.panel.webview.html = LoadingTemplate.generate(message);
  }

  /**
   * Show error message
   */
  public showError(error: string): void {
    this.logger.error('Showing error:', error);
    this.panel.webview.html = ErrorTemplate.generate(error);
  }

  /**
   * Show unsupported file type message
   */
  public showUnsupported(fileName?: string): void {
    this.panel.webview.html = UnsupportedTemplate.generate(fileName);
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
}
