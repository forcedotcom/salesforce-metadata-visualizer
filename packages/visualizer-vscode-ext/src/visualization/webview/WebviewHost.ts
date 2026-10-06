/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import * as vscode from 'vscode';
import { randomBytes } from 'crypto';
import {
  Logger,
  ITelemetry,
  WebviewMessage,
  VALID_MESSAGE_TYPES,
} from '@salesforce/metadata-core-sdk';
import { LoadingTemplate } from './templates/LoadingTemplate';
import { UnsavedChangesTemplate } from './templates/UnsavedChangesTemplate';
import { UnsupportedTemplate } from './templates/UnsupportedTemplate';
import { HeaderBarTemplate } from './templates/HeaderBarTemplate';
import { injectWebviewSetup } from './vscodeHostApiBootstrap';

export interface WebviewLayoutOptions {
  /** When false, no header (e.g. loading). When true or omitted, header with current file name is shown. */
  showHeader?: boolean;
}

/**
 * Apply layout: when showHeader is true, wrap with the host's source-aware title; then inject webview setup.
 */
function applyWebviewLayout(
  html: string,
  options: WebviewLayoutOptions,
  headerTitle: string,
  renderId?: string
): string {
  if (options?.showHeader === false) {
    return injectWebviewSetup(html, renderId);
  }
  return injectWebviewSetup(
    HeaderBarTemplate.wrapContent(html, { fileName: headerTitle || '' }),
    renderId
  );
}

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
  private static telemetry: ITelemetry | undefined;
  private panel: vscode.WebviewPanel;
  private logger: Logger;
  private disposables: vscode.Disposable[] = [];
  private disposed = false;
  private lastHtml: string = '';
  /** Source-aware title shown in the header. */
  private headerTitle: string = '';
  /** Render correlation id embedded into the next page bootstrap. */
  private currentRenderId?: string;
  /** Current nonce for CSP script-src */
  private currentNonce: string = '';

  private constructor(panel: vscode.WebviewPanel) {
    this.panel = panel;
    this.logger = new Logger('WebviewHost');

    // Handle panel disposal
    this.panel.onDidDispose(() => this.disposeInternal(false), null, this.disposables);

    // Update context variable when panel visibility changes
    // webviewActive context variable helps in tracking if the current tab in focus/active is a webview and if so decide on showing certain
    // action buttons like in this case maximize web view button
    this.panel.onDidChangeViewState(
      (e) => {
        vscode.commands.executeCommand(
          'setContext',
          'sf.metadata.viz.ctx.webviewActive',
          e.webviewPanel.active
        );
      },
      null,
      this.disposables
    );

    // Set initial context state
    vscode.commands.executeCommand('setContext', 'sf.metadata.viz.ctx.webviewActive', panel.active);

    // Listen for theme changes and reload webview
    const themeChangeDisposable = vscode.window.onDidChangeActiveColorTheme(() => {
      this.logger.info('Theme changed, reloading webview content');
      this.reloadWebview();
    });
    this.disposables.push(themeChangeDisposable);

    this.logger.info('WebviewHost created');
  }

  /**
   * Validate and filter trusted sources to only allow HTTPS URLs.
   * Prevents plugins from declaring HTTP or malformed URLs.
   * @param sources Array of URLs to validate
   * @returns Space-separated string of valid HTTPS URLs, or empty string if none valid
   */
  private validateTrustedSources(sources: string[] | undefined): string {
    if (!sources || sources.length === 0) {
      return '';
    }

    const validSources = sources.filter((source) => {
      try {
        const url = new URL(source);
        return url.protocol === 'https:';
      } catch {
        return false;
      }
    });

    return validSources.length > 0 ? ' ' + validSources.join(' ') : '';
  }

  /**
   * Generate CSP meta tag with nonce for script security.
   * Prevents unauthorized script execution and network requests from webview.
   *
   * Plugin Script Injection Context:
   * - Flow and Object plugins dynamically load Mermaid.js from cdn.jsdelivr.net
   * - Example: document.createElement('script'); script.src = 'https://cdn.jsdelivr.net/npm/mermaid@10/...'
   * - Without trustedSources, CSP blocks this with: "Refused to load the script ... violates CSP directive"
   * - With trustedSources.scripts: ['https://cdn.jsdelivr.net'], the load is permitted
   *
   * Example Output (with trusted sources):
   *   <meta http-equiv="Content-Security-Policy" content="
   *     default-src 'none';
   *     style-src vscode-webview://... 'unsafe-inline' https://cdn.jsdelivr.net;
   *     script-src 'nonce-abc123' vscode-webview://... https://cdn.jsdelivr.net;
   *     img-src vscode-webview://... data:;
   *     font-src vscode-webview://...;
   *     connect-src 'none';
   *   ">
   *
   * Example Output (without trusted sources):
   *   script-src 'nonce-abc123' vscode-webview://...;
   *   connect-src 'none';
   *
   * @param trustedSources Optional trusted CDN sources declared by plugins
   */
  private generateCspMetaTag(trustedSources?: {
    scripts?: string[];
    styles?: string[];
    connect?: string[];
  }): string {
    // This nonce is bound to the HTML produced by the enclosing injectCsp call;
    // generation, CSP insertion, and script-tag insertion must remain in lockstep.
    this.currentNonce = randomBytes(16).toString('base64');
    const cspSource = this.panel.webview.cspSource;

    // Build CSP directives with optional trusted sources (validated to HTTPS only)
    const scriptSrc = `'nonce-${this.currentNonce}' ${cspSource}${this.validateTrustedSources(trustedSources?.scripts)}`;
    const styleSrc = `${cspSource} 'unsafe-inline'${this.validateTrustedSources(trustedSources?.styles)}`;

    // connect-src: replace 'none' with trusted sources if declared; otherwise block all network requests
    // Note: .trim() removes leading space from validateTrustedSources (needed for concatenation above, not here)
    const connectSrc = trustedSources?.connect
      ? this.validateTrustedSources(trustedSources.connect).trim() || `'none'`
      : `'none'`;

    return (
      `<meta http-equiv="Content-Security-Policy" content="` +
      `default-src 'none'; ` +
      `style-src ${styleSrc}; ` +
      `script-src ${scriptSrc}; ` +
      `img-src ${cspSource} data:; ` +
      `font-src ${cspSource}; ` +
      `connect-src ${connectSrc};">`
    );
  }

  /**
   * Inject CSP meta tag into HTML document and add nonce to script tags.
   * Adds CSP after <head> or before </head> if present, otherwise before </body>.
   * @param trustedSources Optional trusted CDN sources declared by plugins
   */
  private injectCsp(
    html: string,
    trustedSources?: { scripts?: string[]; styles?: string[]; connect?: string[] }
  ): string {
    const cspTag = this.generateCspMetaTag(trustedSources);

    // Add nonce attribute to all script tags
    const htmlWithNonce = html.replace(
      /<script(?!\s+nonce=)/g,
      `<script nonce="${this.currentNonce}"`
    );

    // Try to inject after <head> tag
    if (htmlWithNonce.includes('<head>')) {
      return htmlWithNonce.replace('<head>', `<head>\n    ${cspTag}`);
    }

    // Otherwise try before </head> tag
    if (htmlWithNonce.includes('</head>')) {
      return htmlWithNonce.replace('</head>', `  ${cspTag}\n  </head>`);
    }

    // Fallback: inject before </body>
    if (htmlWithNonce.includes('</body>')) {
      return htmlWithNonce.replace('</body>', `  ${cspTag}\n  </body>`);
    }

    // Last resort: prepend to HTML
    return cspTag + '\n' + htmlWithNonce;
  }

  /**
   * Lock the tab group containing this webview to prevent other files from opening there.
   * This ensures the webview maintains its dedicated space in the editor layout.
   *
   * @returns Promise that resolves when lock attempt completes
   *
   * @remarks
   * - Requires VS Code 1.61+ for lockEditorGroup command
   * - Uses panel.reveal() to ensure correct tab group is focused before locking
   */
  private async lockWebviewTabGroup(): Promise<void> {
    try {
      // Ensure the panel is focused first
      this.panel.reveal(this.panel.viewColumn, false); // preserveFocus: false to grab focus

      // Small delay to ensure focus has shifted
      await new Promise((resolve) => setTimeout(resolve, 50));

      // Now lock the active group
      await vscode.commands.executeCommand('workbench.action.lockEditorGroup');
    } catch (error) {
      this.logger.error('Error locking webview:', error);
    }
  }

  /**
   * Unlock the active tab group if it's empty after webview disposal.
   * VS Code keeps focus on the group where a tab was closed, so the active group
   * is the one that contained the webview.
   */
  private async unlockWebviewTabGroup(): Promise<void> {
    try {
      if (vscode.window.tabGroups.activeTabGroup.tabs.length === 0) {
        await vscode.commands.executeCommand('workbench.action.unlockEditorGroup');
      }
    } catch (error) {
      this.logger.error('Error unlocking tab group:', error);
    }
  }

  /**
   * Create or get existing webview host (singleton - reuses same panel)
   * Opens in rightmost column by default, or creates a new column if rightmost has non-visualizer tabs
   */
  public static createOrShow(
    extensionUri: vscode.Uri,
    _filePath: string,
    panelOptions?: vscode.WebviewPanelOptions,
    additionalResourceRoot?: vscode.Uri
  ): WebviewHost {
    // Open visualization in the rightmost column.
    // Previously used viewColumn: 99 to force a new rightmost column, but
    // VS Code 1.116+ (Chromium 142) has a CSS Anchor Positioning bug where
    // webview overlays in force-created columns beyond ViewColumn.Nine get
    // placed off-screen (anchor(top) resolves to the window height instead
    // of the editor group y). We now cap at ViewColumn.Nine (9) to stay
    // within the official API range while preserving the "open at far right".
    let viewColumn: vscode.ViewColumn = vscode.ViewColumn.Beside;

    const allGroups = vscode.window.tabGroups.all;
    if (allGroups.length > 0) {
      const sortedGroups = [...allGroups].sort((a, b) => a.viewColumn - b.viewColumn);
      const rightMostGroup = sortedGroups[sortedGroups.length - 1];
      if (rightMostGroup.tabs.length === 0) {
        // Reuse empty rightmost group (in case a condition occur like empty locked tabgroup - rare condition)
        viewColumn = rightMostGroup.viewColumn;
      } else {
        // Open in a new column to the right, capped at Nine (9)
        viewColumn = Math.min(
          rightMostGroup.viewColumn + 1,
          vscode.ViewColumn.Nine
        ) as vscode.ViewColumn;
      }
    }

    // If we already have a panel, reveal it and reuse it
    if (WebviewHost.currentInstance) {
      // Reveal without changing the view column to maintain consistent width
      // preserveFocus: true prevents stealing focus from the editor
      WebviewHost.currentInstance.panel.reveal(undefined, true);

      // This is to prevent webview from loading as preview mode.
      vscode.commands.executeCommand('workbench.action.keepEditor');
      return WebviewHost.currentInstance;
    }

    // Create new panel with specified view column
    const resourceRoots = [extensionUri];
    if (additionalResourceRoot) {
      resourceRoots.push(additionalResourceRoot);
    }

    const panel = vscode.window.createWebviewPanel(
      'salesforceVisualizer',
      'Visualization',
      { viewColumn, preserveFocus: false },
      {
        enableScripts: true,
        retainContextWhenHidden: panelOptions?.retainContextWhenHidden ?? true,
        localResourceRoots: resourceRoots,
        ...panelOptions,
      }
    );
    panel.iconPath = {
      light: vscode.Uri.joinPath(extensionUri, 'assets', 'visualization-tab-icon.svg'),
      dark: vscode.Uri.joinPath(extensionUri, 'assets', 'visualization-tab-icon.svg'),
    };
    WebviewHost.currentInstance = new WebviewHost(panel);
    WebviewHost.currentInstance.lockWebviewTabGroup();
    return WebviewHost.currentInstance;
  }

  /**
   * Create WebviewHost from an existing webview panel (for CustomTextEditor in Easy Mode)
   * This doesn't use the singleton pattern since the panel is externally managed
   */
  public static fromExisting(
    panel: vscode.WebviewPanel,
    extensionUri: vscode.Uri,
    _filePath: string,
    additionalResourceRoot?: vscode.Uri
  ): WebviewHost {
    // Configure webview options
    const resourceRoots = [extensionUri];
    if (additionalResourceRoot) {
      resourceRoots.push(additionalResourceRoot);
    }
    panel.webview.options = {
      enableScripts: true,
      localResourceRoots: resourceRoots,
    };

    // Create a new instance WITHOUT setting it as currentInstance
    // This allows the custom editor to manage its own panel lifecycle
    const host = new WebviewHost(panel);
    host.lockWebviewTabGroup();
    return host;
  }

  /**
   * Get current instance (if exists)
   */
  public static get currentPanel(): WebviewHost | undefined {
    return WebviewHost.currentInstance;
  }

  public static setTelemetry(telemetry: ITelemetry): void {
    WebviewHost.telemetry = telemetry;
  }

  /**
   * Set the source-aware header title used by all views (error, plugin, unsupported).
   */
  public setHeaderTitle(title: string): void {
    this.headerTitle = title;
  }

  public setCurrentRenderId(renderId: string): void {
    this.currentRenderId = renderId;
  }

  /**
   * Show HTML content from a plugin (or error/unsupported templates).
   * Header is shown using the current source title. CSP is injected with plugin-declared trusted sources.
   *
   * @param html Plugin-rendered HTML content
   * @param trustedSources Optional CDN sources for CSP (validated to HTTPS only, added to script-src/style-src/connect-src)
   */
  public showContent(
    html: string,
    trustedSources?: { scripts?: string[]; styles?: string[]; connect?: string[] }
  ): void {
    const layoutHtml = applyWebviewLayout(
      html,
      { showHeader: true },
      this.headerTitle,
      this.currentRenderId
    );
    this.paintHtml(this.injectCsp(layoutHtml, trustedSources));
  }

  /**
   * Reload the webview with the last rendered HTML
   * This is used when the theme changes to refresh the content
   * @private
   */
  private reloadWebview(): void {
    if (this.lastHtml) {
      // Force reload by clearing HTML first, then setting it
      // VS Code webview skips reload if HTML is identical, so we clear it first
      this.panel.webview.html = '';
      this.panel.webview.html = this.lastHtml;
    }
  }

  /**
   * Paint and remember the exact page that is currently visible. Theme reloads
   * must restore every host view, not only plugin content.
   */
  private paintHtml(html: string): void {
    this.panel.webview.html = html;
    this.lastHtml = html;
  }

  /**
   * Show loading state with spinner. Header is not shown for loading.
   */
  public showLoading(message: string = 'Loading visualization...'): void {
    const layoutHtml = applyWebviewLayout(
      LoadingTemplate.generate(message),
      { showHeader: false },
      this.headerTitle,
      this.currentRenderId
    );
    this.paintHtml(this.injectCsp(layoutHtml));
  }

  /**
   * Show unsaved changes state. Header is not shown.
   */
  public showUnsavedChanges(): void {
    const layoutHtml = applyWebviewLayout(
      UnsavedChangesTemplate.generate(),
      { showHeader: false },
      this.headerTitle,
      this.currentRenderId
    );
    this.paintHtml(this.injectCsp(layoutHtml));
  }

  /**
   * Show unsupported file type message. Header uses current file name.
   */
  public showUnsupported(fileName?: string): void {
    const html = UnsupportedTemplate.generate(fileName);
    const layoutHtml = applyWebviewLayout(
      html,
      { showHeader: true },
      this.headerTitle,
      this.currentRenderId
    );
    this.paintHtml(this.injectCsp(layoutHtml));
  }

  /**
   * Register message handler
   */
  public onDidReceiveMessage(
    handler: (message: WebviewMessage) => Promise<void> | void
  ): vscode.Disposable {
    return this.panel.webview.onDidReceiveMessage(async (rawMessage: unknown) => {
      try {
        const msg = rawMessage as Record<string, unknown>;
        if (typeof msg?.type !== 'string' || !VALID_MESSAGE_TYPES.has(msg.type)) {
          this.logger.warn('Ignoring unknown webview message type:', msg?.type);
          return;
        }
        await handler(rawMessage as WebviewMessage);
      } catch (error) {
        this.logger.error('Error handling message:', error);
        const message = rawMessage as { type?: unknown };
        WebviewHost.telemetry?.sendException('webview.messageHandler.error', error, {
          messageType: typeof message?.type === 'string' ? message.type : 'unknown',
        });
      }
    });
  }

  /**
   * Post message to webview
   */
  public postMessage(message: WebviewMessage): Thenable<boolean> {
    return this.panel.webview.postMessage(message);
  }

  /**
   * Get the underlying panel (for plugin access)
   */
  public getPanel(): vscode.WebviewPanel {
    return this.panel;
  }

  /**
   * Get the view column of the webview panel
   */
  public getViewColumn(): vscode.ViewColumn | undefined {
    return this.panel.viewColumn;
  }

  /**
   * Check if the webview is currently visible and active
   */
  public isVisible(): boolean {
    return this.panel.visible;
  }

  /**
   * Dispose the panel
   */
  public dispose(): void {
    this.disposeInternal(true);
  }

  private disposeInternal(disposePanel: boolean): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    if (WebviewHost.currentInstance === this) {
      WebviewHost.currentInstance = undefined;
    }

    // Clear context variable
    vscode.commands.executeCommand('setContext', 'sf.metadata.viz.ctx.webviewActive', false);

    // Dispose all subscriptions
    if (disposePanel) {
      this.panel.dispose();
    }

    while (this.disposables.length) {
      const disposable = this.disposables.pop();
      if (disposable) {
        disposable.dispose();
      }
    }

    this.unlockWebviewTabGroup();

    this.logger.info('WebviewHost disposed');
  }

  /** Reset static state — used during deactivation and test isolation. */
  static reset(): void {
    WebviewHost.currentInstance = undefined;
    WebviewHost.telemetry = undefined;
  }
}
