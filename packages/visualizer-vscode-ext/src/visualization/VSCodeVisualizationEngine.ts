/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import {
  VisualizationEngine,
  VisualizationResult,
  PluginManager,
} from '@salesforce/metadata-visualizer-core';
import {
  IPlatformContext,
  Logger,
  PLUGINS_DIR,
  PLUGINS_DIST_DIR,
  REACT_UI_DIR_NAME,
} from '@salesforce/metadata-core-sdk';
import { VSCodeHelpers } from '../utils/vscodeHelpers';
import { VisualizationMode } from '../types/VisualizationMode';
import { WebviewHost } from './webview/WebviewHost';
import { VisualizerModeFactory } from './modes';
import { VisualizerConfigStore } from '../utils/VisualizerConfigStore';
import { UnsupportedTemplate } from './webview/templates/UnsupportedTemplate';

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
  private logger: Logger;
  private configStore: VisualizerConfigStore;
  activeVizPaths: string[] = [];
  private extensionUriVSCode?: vscode.Uri; // VS Code specific URI (for webview operations)

  constructor(context: IPlatformContext, pluginManager: PluginManager) {
    super(context, pluginManager);
    this.logger = new Logger('VSCodeVisualizationEngine');
    this.configStore = new VisualizerConfigStore();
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
    this.logger.info(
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
    const pluginsReactBuildUri = this.findPluginsReactBuildUri();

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

    // Handle unsupported files by showing the template
    if (!this.canVisualize(filePath)) {
      this.handleUnsupportedFile(host, filePath);
      return;
    }

    host.showLoading();
    if (this.isDocumentDirty(filePath)) {
      return;
    }

    try {
      this.logger.debug(
        'Visualizing metadata (Framework handles parsing, validation, and rendering)...'
      );

      const result = await this.visualize(filePath);

      await this.displayVisualization(result, host);

      this.logger.success('Visualization displayed successfully');
    } catch (error) {
      this.handleRenderError(error, host);
      if (existingPanel) {
        throw error;
      }
    }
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
   * The HTML from renderer.render() already includes:
   * - <head> with stylesheets, meta tags
   * - <body> with visualization content
   * - <script> tags for JavaScript
   *
   * For React apps, converts relative asset paths to webview URIs.
   *
   * @private
   */
  private async displayVisualization(
    result: VisualizationResult,
    host: WebviewHost
  ): Promise<void> {
    const { plugin, rendered, validation, filePath } = result;

    this.logger.info(`Using plugin: ${plugin.metadata.name} (${plugin.metadata.id})`);

    // Show validation errors if any
    if (validation && !validation.valid) {
      this.logger.warn('Validation errors found:', validation.errors);
      if (validation.errors && validation.errors.length > 0) {
        VSCodeHelpers.showWarning(
          `Validation errors in ${path.basename(filePath)}: ${validation.errors[0]}`
        );
      }
    }
    if (validation && validation.warnings && validation.warnings.length > 0) {
      this.logger.debug('Validation warnings:', validation.warnings);
    }

    this.logger.debug('Displaying rendered HTML in webview...');

    // Convert asset paths to webview URIs for React apps
    // Use exact pluginId from plugin.metadata.id (no extraction logic)
    const pluginId = plugin.metadata.id;
    let html = rendered.html;
    html = this.convertAssetPathsToWebviewUris(html, host.getPanel().webview, pluginId);

    // Log HTML snippet for debugging (first 500 chars)
    this.logger.debug(`HTML preview: ${html.substring(0, 500)}...`);

    host.showContent(html);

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
   * Find React builds directory URI in extension
   *
   * Returns the URI to extension/{PLUGINS_DIST_DIR}/plugins/ where React builds are copied by CopyWebpackPlugin.
   * React builds are always copied here during webpack bundling.
   *
   * @returns URI to extension/{PLUGINS_DIST_DIR}/plugins/ directory (React builds location), or undefined if not found
   * @private
   */
  private findPluginsReactBuildUri(): vscode.Uri | undefined {
    if (this.extensionUriVSCode) {
      // Webpack copies to {PLUGINS_DIST_DIR}/plugins/, use constant instead of hardcoding
      const pluginsPath = path.join(this.extensionUriVSCode.fsPath, PLUGINS_DIST_DIR, PLUGINS_DIR);
      if (fs.existsSync(pluginsPath)) {
        console.log(
          `[VSCodeVisualizationEngine] Found React builds in extension/${PLUGINS_DIST_DIR}/${PLUGINS_DIR}/: ${pluginsPath}`
        );
        return vscode.Uri.file(pluginsPath);
      }
    }
    return undefined;
  }

  /**
   * Convert relative asset paths in HTML to webview URIs
   *
   * React apps have separate CSS/JS files that need to be accessible via webview URIs.
   * This method finds asset references and converts them to webview-compatible URIs.
   *
   * Uses directory name (extracted from metadata ID) to match build output structure.
   *
   * @param html HTML content with asset references
   * @param webview VS Code webview instance
   * @param pluginId Plugin ID from plugin.metadata.id (e.g., 'salesforce.permissionset')
   * @private
   */
  private convertAssetPathsToWebviewUris(
    html: string,
    webview: vscode.Webview,
    pluginId: string
  ): string {
    let convertedHtml = html;

    const pluginsReactBuildUri = this.findPluginsReactBuildUri();
    if (!pluginsReactBuildUri) {
      console.log(
        `[VSCodeVisualizationEngine] Could not find React builds directory, skipping asset conversion`
      );
      return html;
    }

    // Assets are in extension/plugins/{pluginId}/ui/ (copied by CopyWebpackPlugin)
    const pluginsBasePath = pluginsReactBuildUri.fsPath;
    console.log(
      `[VSCodeVisualizationEngine] Converting asset paths using plugins base: ${pluginsBasePath}`
    );

    // Extract directory name from metadata ID to match build output structure
    const pluginDirName = this.extractPluginDirName(pluginId);
    this.logger.debug(
      `Converting asset paths for plugin: ${pluginId} (directory: ${pluginDirName})`
    );

    // Convert CSS asset paths
    const cssRegex = /<link[^>]*href=["']([^"']+\.css[^"']*)["'][^>]*>/gi;
    convertedHtml = convertedHtml.replace(cssRegex, (match, assetPath) => {
      // Skip if already a webview URI or absolute URL
      if (assetPath.startsWith('vscode-webview:') || assetPath.startsWith('http')) {
        return match;
      }

      // Convert relative path to absolute file path
      // Asset paths in React builds are relative to the ui directory (e.g., "./assets/index.css")
      // Assets are in extension/plugins/{pluginDirName}/ui/ (copied by CopyWebpackPlugin)
      // Use directory name (not metadata ID) to match build output structure
      const normalizedPath = assetPath.startsWith('./') ? assetPath.substring(2) : assetPath;
      const uiPath = path.isAbsolute(normalizedPath)
        ? normalizedPath
        : path.join(pluginsBasePath, pluginDirName, REACT_UI_DIR_NAME, normalizedPath);
      // Fallback to webview/ for Handlebars plugins (legacy)
      const webviewPath = path.isAbsolute(normalizedPath)
        ? normalizedPath
        : path.join(pluginsBasePath, pluginDirName, 'webview', normalizedPath);
      const absolutePath = fs.existsSync(uiPath) ? uiPath : webviewPath;

      // Check if file exists
      if (!fs.existsSync(absolutePath)) {
        this.logger.warn(`Asset file not found: ${absolutePath}`);
        return match;
      }

      // Convert to webview URI
      const webviewUri = webview.asWebviewUri(vscode.Uri.file(absolutePath));
      this.logger.debug(`Converted CSS: ${assetPath} -> ${webviewUri.toString()}`);
      return match.replace(assetPath, webviewUri.toString());
    });

    // Convert JS asset paths
    const jsRegex = /<script[^>]*src=["']([^"']+\.js[^"']*)["'][^>]*><\/script>/gi;
    convertedHtml = convertedHtml.replace(jsRegex, (match, assetPath) => {
      // Skip if already a webview URI or absolute URL
      if (assetPath.startsWith('vscode-webview:') || assetPath.startsWith('http')) {
        return match;
      }

      // Convert relative path to absolute file path
      // Asset paths in React builds are relative to the ui directory (e.g., "./assets/index.js")
      // Assets are in extension/plugins/{pluginDirName}/ui/ (copied by CopyWebpackPlugin)
      // Use directory name (not metadata ID) to match build output structure
      const normalizedPath = assetPath.startsWith('./') ? assetPath.substring(2) : assetPath;
      const uiPath = path.isAbsolute(normalizedPath)
        ? normalizedPath
        : path.join(pluginsBasePath, pluginDirName, REACT_UI_DIR_NAME, normalizedPath);
      // Fallback to webview/ for Handlebars plugins (legacy)
      const webviewPath = path.isAbsolute(normalizedPath)
        ? normalizedPath
        : path.join(pluginsBasePath, pluginDirName, 'webview', normalizedPath);
      const absolutePath = fs.existsSync(uiPath) ? uiPath : webviewPath;

      // Check if file exists
      if (!fs.existsSync(absolutePath)) {
        this.logger.warn(`Asset file not found: ${absolutePath}`);
        return match;
      }

      // Convert to webview URI
      const webviewUri = webview.asWebviewUri(vscode.Uri.file(absolutePath));
      this.logger.debug(`Converted JS: ${assetPath} -> ${webviewUri.toString()}`);
      return match.replace(assetPath, webviewUri.toString());
    });

    return convertedHtml;
  }

  /**
   * Handle unsupported files by displaying the unsupported template
   * @private
   */
  private handleUnsupportedFile(host: WebviewHost, filePath: string): void {
    const html = UnsupportedTemplate.generate(path.basename(filePath));
    host.showContent(html);
    this.logger.info('Shown unsupported template for file: ' + filePath);
  }

  /**
   * Handle rendering errors
   * @private
   */
  private handleRenderError(error: unknown, host: WebviewHost): void {
    this.logger.error('Error rendering visualization:', error);

    // Check if no plugin found
    if (error instanceof Error && error.message.includes('No visualizer plugin available')) {
      this.logger.warn('No plugin found for file type');
      host.showUnsupported();
      return;
    }

    // Other errors
    VSCodeHelpers.showError(
      `Failed to visualize: ${error instanceof Error ? error.message : String(error)}`
    );
    host.showError(error instanceof Error ? error.message : String(error));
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
}
