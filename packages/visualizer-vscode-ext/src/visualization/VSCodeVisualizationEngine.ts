/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import * as path from 'path';
import {
  VisualizationEngine,
  VisualizationResult,
  PluginManager,
} from '@salesforce/metadata-visualizer-core';
import {
  IPlatformContext,
  ILogger,
  PLUGINS_DIR,
  PLUGINS_DIST_DIR,
  REACT_UI_DIR_NAME,
  PluginError,
  WebviewMessageType,
} from '@salesforce/metadata-core-sdk';
import { VSCodeHelpers } from '../utils/vscodeHelpers';
import { VisualizationMode } from '../types/VisualizationMode';
import { WebviewHost } from './webview/WebviewHost';
import { VisualizerModeFactory } from './modes';
import { VisualizerConfigStore } from '../utils/VisualizerConfigStore';
import type { HeaderBarConfig } from './webview/templates/HeaderBarTemplate';
import { VisualizerFileSystem } from '../adapters/VisualizerFileSystem';
import { ErrorTemplate } from './webview/templates/ErrorTemplate';

/**
 * VS Code specific visualization engine
 * Extends base VisualizationEngine with VS Code display capabilities
 *
 * Responsibilities:
 * - Delegates complete visualization lifecycle (parsing, validation, rendering) to base VisualizationEngine
 * - Handles VS Code specific display (webviews, panels)
 * - Manages WebviewHost lifecycle
 * - Provides configuration via VisualizerConfigStore utility
 */
export class VSCodeVisualizationEngine extends VisualizationEngine {
  private configStore: VisualizerConfigStore;
  private fileSystem: VisualizerFileSystem;
  activeVizPaths: string[] = [];
  private extensionUriVSCode?: vscode.Uri; // VS Code specific URI (for webview operations)
  private vsCodeLogger: ILogger; // VS Code specific logger (separate from base class logger)
  private errorUnsubscribe?: () => void; // Error manager subscription cleanup
  private currentHost?: WebviewHost; // Track current webview host for error panel display
  private currentHeaderBarConfig?: HeaderBarConfig; // Header bar for loading/error screens

  constructor(context: IPlatformContext, pluginManager: PluginManager) {
    super(context, pluginManager);
    this.vsCodeLogger = context.logger.createChild('VSCodeVisualizationEngine');
    this.configStore = new VisualizerConfigStore();
    this.fileSystem = new VisualizerFileSystem();

    // Subscribe to error events from the framework
    this.setupErrorHandling();
  }

  /**
   * Get configuration store utility
   */
  getConfig(): VisualizerConfigStore {
    return this.configStore;
  }

  /**
   * Visualize and display in VS Code webview
   *
   * This is the main entry point for VS Code visualization.
   * Framework handles parsing, validation, and rendering.
   * This layer only handles display.
   *
   * @param documentUri URI of the document to visualize
   * @param extensionUri URI of the extension
   * @param mode Visualization mode (defaults to PRO_CODE)
   * @param existingPanel Optional existing webview panel (for custom editors in Easy Mode)
   *                      If provided, wraps the existing panel instead of creating a new one
   */
  async visualizeAndRender(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri,
    mode: VisualizationMode = VisualizationMode.PRO_CODE,
    existingPanel?: vscode.WebviewPanel
  ): Promise<void> {
    const filePath = documentUri.fsPath;
    this.vsCodeLogger.info(
      `Visualizing and rendering: ${filePath} (mode: ${mode}${existingPanel ? ', using existing panel' : ''})`
    );

    // Store VS Code extensionUri for use in asset path conversion
    this.extensionUriVSCode = extensionUri;

    // Find React builds directory for localResourceRoots
    // This MUST be done BEFORE creating WebviewHost because:
    // 1. VS Code webviews have Content Security Policy (CSP) restrictions
    // 2. localResourceRoots specifies which directories the webview can access
    // 3. React apps have CSS/JS assets that need to be loaded from {PLUGINS_DIST_DIR}/plugins/{pluginId}/ui/assets/
    // 4. Without adding this directory to localResourceRoots, the webview will block loading those assets
    const pluginsReactBuildUri = await this.findPluginsReactBuildUri();

    if (pluginsReactBuildUri) {
      console.log(
        `[VSCodeVisualizationEngine] Adding React builds to localResourceRoots: ${pluginsReactBuildUri.fsPath}`
      );
    } else {
      console.log(`[VSCodeVisualizationEngine] Could not find React builds directory`);
    }

    // Create or wrap WebviewHost based on whether we have an existing panel
    let host: WebviewHost;

    if (existingPanel) {
      host = WebviewHost.fromExisting(existingPanel, extensionUri, filePath, pluginsReactBuildUri);
    } else {
      const modeImpl = VisualizerModeFactory.getMode(mode);
      const panelOptions = modeImpl.getPanelOptions();
      host = WebviewHost.createOrShow(extensionUri, filePath, panelOptions, pluginsReactBuildUri);
    }

    // Track current host for error panel display
    this.currentHost = host;

    // Setup postMessage handlers for error actions
    this.setupPostMessageHandlers(host, filePath);

    // Handle unsupported files by showing the template
    if (!this.canVisualize(filePath)) {
      await this.handleUnsupportedFile(host, filePath);
      return;
    }

    const settingsIconSvg = await this.loadSettingsIconSvg();
    this.currentHeaderBarConfig = {
      fileName: path.basename(filePath),
      settingsIconSvg,
    };
    host.showLoading('Loading visualization...');

    if (this.isDocumentDirty(filePath)) {
      return;
    }

    this.vsCodeLogger.debug(
      'Visualizing metadata (Framework handles parsing, validation, and rendering)...'
    );

    // Call framework's visualize method (handles errors internally)
    const result = await this.visualize(filePath);

    // Check if visualization succeeded
    if (result === null) {
      // Error occurred - already reported to ErrorManager
      // ErrorManager listener will trigger showErrorPanel()
      this.vsCodeLogger.warn('Visualization failed - errors reported to ErrorManager');
      return;
    }

    // Display the successful visualization
    await this.displayVisualization(result, host);
    this.vsCodeLogger.success('Visualization displayed successfully');
  }

  /**
   * Determine if the target file (or any visualization-dependent file) has unsaved changes.
   *
   * Behavior:
   * - If the responsible visualizer plugin exposes `parser.getVizDependentFilePaths(filePath)`,
   *   those paths are included in the dirty check (to account for derived/related docs).
   * - Otherwise, only the target file is checked.
   * - The check scans VS Code's open text documents and returns true if any matching
   *   document is currently marked as dirty.
   *
   * @param filePath Absolute path of the file to check.
   * @returns True if the file or any dependent file has unsaved changes; false otherwise.
   */
  private isDocumentDirty(filePath: string): boolean {
    // Find visualizer plugin that can handle this file
    const plugin = this.pluginManager.findVisualizerPluginForFile(filePath);

    const normalizedTargetPath = path.normalize(filePath);

    const pathsToCheck = [normalizedTargetPath];

    if (plugin?.parser.getVizDependentFilePaths) {
      pathsToCheck.push(...(plugin?.parser.getVizDependentFilePaths(filePath) || []));
    }

    for (const document of vscode.workspace.textDocuments) {
      const documentPath = path.normalize(document.fileName);

      if (document.isDirty && pathsToCheck.some((path) => path === documentPath)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Display visualization result in VS Code webview
   *
   * Framework already rendered complete HTML, platform layer only handles display.
   * All plugins now use React, so we process React app HTML.
   *
   * @private
   */
  private async displayVisualization(
    result: VisualizationResult,
    host: WebviewHost
  ): Promise<void> {
    const { plugin, rendered, validation, filePath } = result;

    const metadata = (plugin as any).metadata;
    this.vsCodeLogger.info(
      `Using plugin: ${metadata?.name || 'unknown'} (${metadata?.id || 'unknown'})`
    );

    // Show validation errors if any
    if (validation && !validation.valid) {
      this.vsCodeLogger.warn('Validation errors found:', validation.errors);
      if (validation.errors && validation.errors.length > 0) {
        VSCodeHelpers.showWarning(
          `Validation errors in ${path.basename(filePath)}: ${validation.errors[0]}`
        );
      }
    }
    if (validation && validation.warnings && validation.warnings.length > 0) {
      this.vsCodeLogger.debug('Validation warnings:', validation.warnings);
    }

    this.vsCodeLogger.debug('Displaying rendered HTML in webview...');

    // Process React app HTML (all plugins now use React)
    const pluginId = (plugin as any).metadata?.id;
    const html = rendered.html;
    const processedHtml = await this.processReactAppHtml(html, host.getPanel().webview, pluginId);

    // Log HTML snippet for debugging (first 500 chars)
    this.vsCodeLogger.debug(`HTML preview: ${processedHtml.substring(0, 500)}...`);

    host.showContent(processedHtml, { headerConfig: this.currentHeaderBarConfig });

    this.activeVizPaths = [filePath];

    if (plugin?.parser.getVizDependentFilePaths) {
      this.activeVizPaths.push(...(plugin?.parser.getVizDependentFilePaths(filePath) || []));
    }

    // Clear active path when the host is disposed
    host.getPanel().onDidDispose(() => {
      this.activeVizPaths = [];
    });
  }

  /**
   * Process React app HTML: Convert asset paths to webview URIs
   *
   * React apps have separate CSS/JS files that need to be accessible via webview URIs.
   * This method finds asset references and converts them to webview-compatible URIs.
   *
   * @param html HTML content with React asset references
   * @param webview VS Code webview instance
   * @param pluginId Plugin ID from plugin.metadata.id (e.g., 'salesforce.permissionset')
   * @returns HTML with converted asset paths
   * @private
   */
  private async processReactAppHtml(
    html: string,
    webview: vscode.Webview,
    pluginId: string
  ): Promise<string> {
    this.vsCodeLogger.debug(`Processing React app HTML for plugin: ${pluginId}`);

    const pluginsReactBuildUri = await this.findPluginsReactBuildUri();
    if (!pluginsReactBuildUri) {
      this.vsCodeLogger.warn(
        `Could not find React builds directory for plugin ${pluginId}, skipping asset conversion`
      );
      return html;
    }

    const pluginsBasePath = pluginsReactBuildUri.fsPath; // {PATH_TO_EXTENSION}}/dist/plugins
    // Use pluginId directly (metadata.id matches folder name)
    this.vsCodeLogger.debug(`Converting React asset paths for plugin: ${pluginId}`);
    html = await this.convertReactAssetPaths(
      html,
      webview,
      pluginsBasePath,
      pluginId,
      /<link[^>]*href=["']([^"']+\.css[^"']*)["'][^>]*>/gi,
      'CSS'
    );
    html = await this.convertReactAssetPaths(
      html,
      webview,
      pluginsBasePath,
      pluginId,
      /<script[^>]*src=["']([^"']+\.js[^"']*)["'][^>]*><\/script>/gi,
      'JS'
    );

    // Resolve @dist/ prefixed paths (simpler, maintainable approach)
    html = await this.resolveDistPaths(html, webview);

    return html;
  }

  /**
   * Convert React asset paths to webview URIs (shared logic for CSS and JS)
   *
   * @param html HTML content to process
   * @param webview VS Code webview instance
   * @param pluginsBasePath Base path to plugins directory
   * @param pluginId Plugin ID (metadata.id, matches folder name)
   * @param regex Regex pattern to match asset references
   * @param assetType Type of asset ('CSS' or 'JS') for logging
   * @returns HTML with converted asset paths
   * @private
   */
  private async convertReactAssetPaths(
    html: string,
    webview: vscode.Webview,
    pluginsBasePath: string,
    pluginId: string,
    regex: RegExp,
    assetType: 'CSS' | 'JS'
  ): Promise<string> {
    // Find all matches first
    const matches = Array.from(html.matchAll(regex));
    let result = html;

    for (const match of matches) {
      const [fullMatch, assetPath] = match;

      // Skip if already a webview URI or absolute URL
      if (assetPath.startsWith('vscode-webview:') || assetPath.startsWith('http')) {
        continue;
      }

      // Convert relative path to absolute file path
      // Asset paths in React builds are relative to the ui directory (e.g., "./assets/index.css")
      // Assets are in extension/plugins/{pluginId}/ui/ (copied by CopyWebpackPlugin)
      const uiPath = this.resolveAssetPath(assetPath, pluginsBasePath, pluginId);

      // Check if file exists
      const fileExists = await this.fileSystem.exists(uiPath);
      if (!fileExists) {
        this.vsCodeLogger.warn(`React ${assetType} asset file not found: ${uiPath}`);
        continue;
      }

      // Convert to webview URI
      const webviewUri = webview.asWebviewUri(vscode.Uri.file(uiPath));

      this.vsCodeLogger.debug(
        `Converted React ${assetType}: ${assetPath} -> ${webviewUri.toString()}`
      );

      // Replace the asset path in the result
      result = result.replace(fullMatch, fullMatch.replace(assetPath, webviewUri.toString()));
    }

    return result;
  }

  /**
   * Resolve @dist/ paths to webview URIs
   *
   * Simple string replacement - replaces @dist/ with extension dist path.
   * Works for any file in the dist folder.
   *
   * @param html HTML content to process
   * @param webview VS Code webview instance
   * @returns HTML with converted @dist/ paths
   * @private
   */
  private async resolveDistPaths(html: string, webview: vscode.Webview): Promise<string> {
    if (!html.includes('@dist/')) {
      return html;
    }

    if (!this.extensionUriVSCode) {
      this.vsCodeLogger.warn('Extension URI not available, skipping @dist/ resolution');
      return html;
    }

    const distBasePath = path.join(this.extensionUriVSCode.fsPath, 'dist');
    const distBaseWebviewUri = webview.asWebviewUri(vscode.Uri.file(distBasePath));

    this.vsCodeLogger.debug(`Resolving @dist/ paths to: ${distBaseWebviewUri.toString()}`);

    return html.replace(/@dist\//g, `${distBaseWebviewUri.toString()}/`);
  }

  /**
   * Resolve asset path to absolute file system path
   * @param assetPath - Relative or absolute asset path
   * @param pluginsBasePath - Base path to plugins directory
   * @param pluginId - ID of the plugin
   * @returns Resolved absolute file path
   * @private
   */
  private resolveAssetPath(assetPath: string, pluginsBasePath: string, pluginId: string): string {
    const normalizedPath = assetPath.startsWith('./') ? assetPath.substring(2) : assetPath;
    return path.isAbsolute(normalizedPath)
      ? normalizedPath
      : path.join(pluginsBasePath, pluginId, REACT_UI_DIR_NAME, normalizedPath);
  }

  /**
   * Find React builds directory URI in extension
   *
   * Returns the URI to extension/{PLUGINS_DIST_DIR}/plugins/ where React builds are copied by CopyWebpackPlugin.
   * React builds are always copied here during webpack bundling.
   *
   * @returns URI to extension/{PLUGINS_DIST_DIR}/plugins/ directory (React builds location), or undefined if not found
   * @private
   */
  private async findPluginsReactBuildUri(): Promise<vscode.Uri | undefined> {
    if (this.extensionUriVSCode) {
      const pluginsPath = path.join(this.extensionUriVSCode.fsPath, PLUGINS_DIST_DIR, PLUGINS_DIR);
      const pathExists = await this.fileSystem.exists(pluginsPath);
      if (pathExists) {
        console.log(
          `[VSCodeVisualizationEngine] Found React builds in extension/${PLUGINS_DIST_DIR}/${PLUGINS_DIR}/: ${pluginsPath}`
        );
        return vscode.Uri.file(pluginsPath);
      }
    }
    return undefined;
  }
  /**
   * Load settings gear icon SVG from assets folder
   * @private
   */
  private async loadSettingsIconSvg(): Promise<string> {
    if (!this.extensionUriVSCode) {
      return '';
    }

    const svgPath = path.join(this.extensionUriVSCode.fsPath, 'assets', 'settings-gear-icon.svg');
    try {
      const result = await this.fileSystem.readFile(svgPath);
      if (result.success && result.data) {
        return result.data;
      } else {
        this.vsCodeLogger.warn('Could not load settings gear icon SVG:', result.error?.message);
        return '';
      }
    } catch (error) {
      this.vsCodeLogger.warn('Could not load settings gear icon SVG:', error);
      return '';
    }
  }

  /**
   * Handle unsupported files by displaying the unsupported template
   * @private
   */
  private async handleUnsupportedFile(host: WebviewHost, filePath: string): Promise<void> {
    const settingsIconSvg = await this.loadSettingsIconSvg();
    this.currentHeaderBarConfig = {
      fileName: path.basename(filePath),
      settingsIconSvg,
    };
    host.showUnsupported(path.basename(filePath), {
      headerConfig: this.currentHeaderBarConfig,
    });
    this.vsCodeLogger.info('Shown unsupported template for file: ' + filePath);
  }

  /**
   * Setup error handling subscription and postMessage handlers
   * @private
   */
  private setupErrorHandling(): void {
    // Subscribe to errors from the error manager
    this.errorUnsubscribe = this.getErrorManager().onError((error) => {
      this.handlePluginError(error);
    });
  }

  /**
   * Handle plugin errors reported by the framework or plugins
   * Automatically shows error panel in webview
   * @private
   */
  private handlePluginError(error: PluginError): void {
    this.vsCodeLogger.error(`Plugin error [${error.category}]:`, error.message);

    // Automatically show error panel when error is reported
    this.showErrorPanel();
  }

  /**
   * Show error panel with the current error
   */
  private showErrorPanel(): void {
    if (!this.currentHost) {
      this.vsCodeLogger.warn('Cannot show error panel: no active visualization');
      return;
    }

    const error = this.getErrorManager().getError();

    if (!error) {
      this.vsCodeLogger.warn('No error found in ErrorManager');
      return;
    }

    const html = ErrorTemplate.generate(error);
    this.currentHost.showContent(html, { headerConfig: this.currentHeaderBarConfig });
  }

  /**
   * Setup postMessage handlers for error-related actions
   * @private
   */
  private setupPostMessageHandlers(host: WebviewHost, filePath: string): void {
    host.onDidReceiveMessage(async (message) => {
      switch (message.type) {
        case WebviewMessageType.PLUGIN_ERROR:
          // Error from plugin webview (postMessage from iframe)
          this.handleIframeError(message.payload, filePath);
          break;

        case 'RETRY_VISUALIZATION':
          // Retry visualization
          await this.retryVisualization(host, filePath);
          break;

        case 'COPY_STACK_TRACE':
          // Copy stack trace to clipboard
          await vscode.env.clipboard.writeText(message.payload);
          vscode.window.showInformationMessage('Stack trace copied to clipboard');
          break;

        case 'openSettings':
          // Header bar settings gear (loading, error, or success view)
          this.vsCodeLogger.debug('Opening Salesforce Metadata Visualizer settings...');
          await vscode.commands.executeCommand('workbench.action.focusFirstEditorGroup');
          await vscode.commands.executeCommand(
            'workbench.action.openSettings',
            VisualizerConfigStore.getSettingsFilterQuery()
          );
          break;
      }
    });
  }

  /**
   * Handle error from plugin webview
   * Enriches error with filePath and pluginId from current visualization context.
   * @private
   */
  private handleIframeError(error: PluginError, filePath: string): void {
    error.filePath = filePath;
    const plugin = this.pluginManager.findVisualizerPluginForFile(filePath);
    if (plugin) {
      error.pluginId = (plugin as any).metadata?.id;
    }
    error.context = {
      ...error.context,
      fileId: filePath,
    };

    this.getErrorManager().reportError(error);
  }

  /**
   * Retry visualization after error
   * @private
   */
  private async retryVisualization(host: WebviewHost, filePath: string): Promise<void> {
    this.vsCodeLogger.info('Retrying visualization...');

    // Clear all errors
    this.clearErrors();

    // Re-visualize
    const documentUri = vscode.Uri.file(filePath);
    if (this.extensionUriVSCode) {
      await this.visualizeAndRender(documentUri, this.extensionUriVSCode);
    }
  }

  /**
   * Clear all errors
   * @private
   */
  private clearErrors(): void {
    this.getErrorManager().clearErrors();
    this.vsCodeLogger.info('Cleared all errors');
  }

  /**
   * Close visualizer panel
   */
  closeVisualizerPanel(): void {
    const host = WebviewHost.currentPanel;
    if (host) {
      host.dispose();
    }
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    // Unsubscribe from error events
    if (this.errorUnsubscribe) {
      this.errorUnsubscribe();
    }

    super.dispose();
  }
}
