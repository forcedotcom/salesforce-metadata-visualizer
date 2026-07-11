/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { randomUUID } from 'crypto';
import {
  VisualizationEngine,
  VisualizationResult,
  PluginManager,
} from '@salesforce/metadata-visualizer-core';
import {
  IPlatformContext,
  ILogger,
  ITelemetry,
  PLUGINS_DIR,
  PLUGINS_DIST_DIR,
  REACT_UI_DIR_NAME,
  PluginError,
  ErrorCategory,
  WebviewMessageType,
  PluginDataResponse,
  EditRequest,
} from '@salesforce/metadata-core-sdk';
import { VSCodeHelpers } from '../utils/vscodeHelpers';
import { AgentBridge } from '../adapters/AgentBridge';
import { VisualizationMode } from '../types/VisualizationMode';
import { WebviewHost } from './webview/WebviewHost';
import { VisualizerModeFactory } from './modes';
import { VisualizerConfigStore } from '../utils/VisualizerConfigStore';
import { VisualizerFileSystem } from '../adapters/VisualizerFileSystem';
import { ErrorTemplate } from './webview/templates/ErrorTemplate';

//Tracks the lifecycle of a single visualization session (panel open -> panel close).
interface SessionState {
  sessionId: string;
  startTime: number;
  currentFilePath: string;
  currentFileExtension: string;
  currentPluginId: string;
  currentFileStartTime: number;
  filesVisualized: Set<string>;
}

const SESSION_ID_PREFIX = 'viz';

function generateSessionId(): string {
  return `${SESSION_ID_PREFIX}_${randomUUID()}`;
}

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
  private telemetry: ITelemetry;
  private session: SessionState | undefined;
  private panelMoveTracked = false;
  private currentHost?: WebviewHost; // Track current webview host for error panel display
  /** Current plugin data context for message-based data requests */
  private currentPluginDataContext?: {
    data: PluginDataResponse['data'];
    filePath: string;
    fileName: string;
    fileId: string;
    /** SelectionGraph (C1): nodes emitted by the parser's optional getSelectableNodes(). */
    selectableNodes?: PluginDataResponse['selectableNodes'];
  };
  private messageHandlerDisposable?: vscode.Disposable;
  private errorListenerUnsubscribe?: () => void;
  /** Delivers vibe-edit requests to the embedded coding agent (lazily created). */
  private agentBridge?: AgentBridge;
  /** Watches the active visualization's source files for on-disk changes (e.g. agent edits). */
  private vizFileWatcher?: vscode.FileSystemWatcher;
  /** Debounce timer for watcher-triggered re-renders. */
  private vizRerenderTimer?: ReturnType<typeof setTimeout>;

  constructor(context: IPlatformContext, pluginManager: PluginManager) {
    super(context, pluginManager);
    this.vsCodeLogger = context.logger.createChild('VSCodeVisualizationEngine');
    this.configStore = new VisualizerConfigStore();
    this.fileSystem = new VisualizerFileSystem();
    this.telemetry = context.telemetry.createChild({ component: 'VSCodeVisualizationEngine' });

    // Subscribe to error events from the framework
    this.setupErrorHandling();
  }

  // Get the current session state (used by registerListeners for context preservation tracking)
  getSession(): SessionState | undefined {
    return this.session;
  }

  /**
   * Get the VS Code logger instance
   */
  getLogger(): ILogger {
    return this.vsCodeLogger;
  }

  /**
   * Get configuration store utility
   */
  getConfig(): VisualizerConfigStore {
    return this.configStore;
  }

  /**
   * Get file system abstraction (path operations, exists, etc.)
   */
  getFileSystem(): VisualizerFileSystem {
    return this.fileSystem;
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
      this.vsCodeLogger.debug(
        `Adding React builds to localResourceRoots: ${pluginsReactBuildUri.fsPath}`
      );
    } else {
      this.vsCodeLogger.debug('Could not find React builds directory');
    }

    // Track whether a new panel is being created (for session tracking)
    const hadExistingPanel = !existingPanel && WebviewHost.currentPanel !== undefined;

    // Create or wrap WebviewHost based on whether we have an existing panel
    let host: WebviewHost;

    if (existingPanel) {
      host = WebviewHost.fromExisting(existingPanel, extensionUri, filePath, pluginsReactBuildUri);
    } else {
      const modeImpl = VisualizerModeFactory.getMode(mode);
      const panelOptions = modeImpl.getPanelOptions();
      host = WebviewHost.createOrShow(extensionUri, filePath, panelOptions, pluginsReactBuildUri);

      // Start a new session if this is a fresh panel (not reused)
      if (!hadExistingPanel) {
        this.startSession(filePath);
        // Delay tracking to skip automatic layout moves during panel creation (~90ms of repositioning)
        setTimeout(() => this.trackPanelLayout(host), 200);
      }
    }

    // Track current host for error panel display; set file name once for header (error, plugin, unsupported)
    this.currentHost = host;
    host.setCurrentFile(this.fileSystem.basename(filePath));

    // Setup postMessage handlers for error actions
    this.setupPostMessageHandlers(host, filePath);

    // Handle unsupported files by showing the template
    if (!this.canVisualize(filePath)) {
      await this.handleUnsupportedFile(host, filePath);
      return;
    }

    if (await this.isDocumentDirty(filePath)) {
      host.showUnsavedChanges();
      return;
    }

    host.showLoading('Loading visualization...');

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
  private async isDocumentDirty(filePath: string): Promise<boolean> {
    const plugin = this.pluginManager.findVisualizerPluginForFile(filePath);

    const normalizedTargetPath = this.fileSystem.normalizePath(filePath);

    const pathsToCheck = [normalizedTargetPath];

    if (plugin?.parser.getVizDependentFilePaths) {
      const dependentPaths = await plugin?.parser?.getVizDependentFilePaths(filePath);
      if (dependentPaths) {
        pathsToCheck.push(...dependentPaths);
      }
    }

    for (const document of vscode.workspace.textDocuments) {
      const documentPath = this.fileSystem.normalizePath(document.fileName);

      if (document.isDirty && pathsToCheck.some((p) => p === documentPath)) {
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
    const { plugin, rendered, validation, filePath, data } = result;

    const metadata = plugin.metadata;
    this.vsCodeLogger.info(`Using plugin: ${metadata.name} (${metadata.id})`);

    // Store plugin data context for message-based data requests
    const timestamp = Date.now();
    const fileId = `${filePath}_${timestamp}`;
    const fileName = this.fileSystem.basename(filePath);
    // SelectionGraph (C1): if the plugin's parser opts in via getSelectableNodes(),
    // compute the normalized nodes once here (host-side) and carry them to the
    // iframe with the data. Guarded so a throwing/absent hook never breaks render.
    let selectableNodes: PluginDataResponse['selectableNodes'];
    try {
      const parser = plugin.parser as {
        getSelectableNodes?: (d: unknown) => PluginDataResponse['selectableNodes'];
      };
      if (typeof parser.getSelectableNodes === 'function') {
        selectableNodes = parser.getSelectableNodes(data);
      }
    } catch (err) {
      this.vsCodeLogger.warn('getSelectableNodes() failed; selection graph unavailable', err);
    }
    this.currentPluginDataContext = {
      data,
      filePath,
      fileName,
      fileId,
      selectableNodes,
    };

    // Show validation errors if any
    if (validation && !validation.valid) {
      this.vsCodeLogger.warn('Validation errors found:', validation.errors);
      if (validation.errors && validation.errors.length > 0) {
        VSCodeHelpers.showWarning(
          `Validation errors in ${this.fileSystem.basename(filePath)}: ${validation.errors[0]}`
        );
      }
    }
    if (validation && validation.warnings && validation.warnings.length > 0) {
      this.vsCodeLogger.debug('Validation warnings:', validation.warnings);
    }

    this.vsCodeLogger.debug('Displaying rendered HTML in webview...');

    // Process React app HTML (all plugins now use React)
    const pluginId = plugin.metadata.id;
    const html = rendered.html;
    const processedHtml = await this.processReactAppHtml(html, host.getPanel().webview, pluginId);

    // Log HTML snippet for debugging (first 500 chars)
    this.vsCodeLogger.debug(`HTML preview: ${processedHtml.substring(0, 500)}...`);

    // Pass plugin-declared trusted sources to webview for CSP directive generation
    // Used by plugins that need external CDN resources (e.g., flow/object plugins load Mermaid from cdn.jsdelivr.net)
    // WebviewHost validates and adds these to the Content-Security-Policy header
    const trustedSources = plugin.getMetadataPluginInfo().trustedSources;

    host.showContent(processedHtml, trustedSources);

    this.activeVizPaths = [filePath];

    if (plugin?.parser.getVizDependentFilePaths) {
      const dependentPaths = await plugin?.parser?.getVizDependentFilePaths(filePath);
      if (dependentPaths) {
        this.activeVizPaths.push(...dependentPaths);
      }
    }

    // Watch the active visualization's source files for on-disk changes so the
    // panel re-renders automatically after an external edit (e.g. a coding
    // agent applying a vibe-edit). This is independent of editor-open state and
    // the autoLoadVisualization setting, both of which the registerListeners
    // handlers depend on and which don't hold for agent-driven file writes.
    this.setupVizFileWatcher(filePath);

    // Track file switch within the same session
    this.trackFileVisualized(
      filePath,
      this.fileSystem.extname(filePath) || 'unknown',
      pluginId ?? 'unknown'
    );

    // Clear active path and end session when the host is disposed
    host.getPanel().onDidDispose(() => {
      this.activeVizPaths = [];
      this.disposeVizFileWatcher();
      this.endSession('panelClosed');
    });
  }

  /**
   * (Re)create a FileSystemWatcher over the active visualization's source files.
   *
   * Re-renders the panel when any tracked file is created/changed/deleted on
   * disk — the agent-edit case, where the changed file may not be open in an
   * editor and autoLoadVisualization may be off. Re-renders always target the
   * original trigger file so the same visualization is rebuilt. Debounced to
   * coalesce multi-file edits (e.g. an agent touching several field files).
   * @private
   */
  private setupVizFileWatcher(triggerFilePath: string): void {
    this.disposeVizFileWatcher();

    if (!this.extensionUriVSCode || this.activeVizPaths.length === 0) {
      return;
    }

    // Watch exactly the tracked paths. A brace pattern over the absolute paths
    // keeps the watcher tight (no broad workspace globbing).
    const pattern =
      this.activeVizPaths.length === 1
        ? this.activeVizPaths[0]
        : `{${this.activeVizPaths.join(',')}}`;
    const watcher = vscode.workspace.createFileSystemWatcher(pattern);

    const onChange = (uri: vscode.Uri) => this.handleVizSourceChanged(triggerFilePath, uri);
    watcher.onDidChange(onChange);
    watcher.onDidCreate(onChange);
    watcher.onDidDelete(onChange);

    this.vizFileWatcher = watcher;
  }

  /**
   * Debounced re-render in response to a tracked source file changing on disk.
   * @private
   */
  private handleVizSourceChanged(triggerFilePath: string, changedUri: vscode.Uri): void {
    if (!this.extensionUriVSCode) {
      return;
    }
    this.vsCodeLogger.debug(`[VizWatcher] Source changed on disk: ${changedUri.fsPath}`);

    if (this.vizRerenderTimer) {
      clearTimeout(this.vizRerenderTimer);
    }
    this.vizRerenderTimer = setTimeout(() => {
      const extensionUri = this.extensionUriVSCode;
      if (!extensionUri) {
        return;
      }
      void this.visualizeAndRender(vscode.Uri.file(triggerFilePath), extensionUri).catch((err) => {
        this.vsCodeLogger.warn('[VizWatcher] Auto re-render failed:', err);
      });
    }, 150);
  }

  /**
   * Tear down the active file watcher and any pending re-render.
   * @private
   */
  private disposeVizFileWatcher(): void {
    if (this.vizRerenderTimer) {
      clearTimeout(this.vizRerenderTimer);
      this.vizRerenderTimer = undefined;
    }
    if (this.vizFileWatcher) {
      this.vizFileWatcher.dispose();
      this.vizFileWatcher = undefined;
    }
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

    const distBasePath = this.fileSystem.join(this.extensionUriVSCode.fsPath, 'dist');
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
    return this.fileSystem.isAbsolute(normalizedPath)
      ? normalizedPath
      : this.fileSystem.join(pluginsBasePath, pluginId, REACT_UI_DIR_NAME, normalizedPath);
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
      const pluginsPath = this.fileSystem.join(
        this.extensionUriVSCode.fsPath,
        PLUGINS_DIST_DIR,
        PLUGINS_DIR
      );
      const pathExists = await this.fileSystem.exists(pluginsPath);
      if (pathExists) {
        this.vsCodeLogger.debug(
          `Found React builds in extension/${PLUGINS_DIST_DIR}/${PLUGINS_DIR}/: ${pluginsPath}`
        );
        return vscode.Uri.file(pluginsPath);
      }
    }
    return undefined;
  }
  /**
   * Handle unsupported files by displaying the unsupported template
   * @private
   */
  private async handleUnsupportedFile(host: WebviewHost, filePath: string): Promise<void> {
    host.showUnsupported(this.fileSystem.basename(filePath));
    this.vsCodeLogger.info('Shown unsupported template for file: ' + filePath);
  }

  /**
   * Setup error handling subscription and postMessage handlers
   * @private
   */
  private setupErrorHandling(): void {
    // Subscribe to error events with new multi-subscriber API
    this.errorListenerUnsubscribe = this.getErrorManager().onErrorReported((error: PluginError) => {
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
    this.showErrorPanel(error);
  }

  /**
   * Show error panel for the given error
   */
  private showErrorPanel(error: PluginError): void {
    if (!this.currentHost) {
      this.vsCodeLogger.warn('Cannot show error panel: no active visualization');
      return;
    }

    const html = ErrorTemplate.generate(error);
    this.currentHost.showContent(html);
  }

  /**
   * Setup postMessage handlers for error-related actions
   * @private
   */
  private setupPostMessageHandlers(host: WebviewHost, filePath: string): void {
    // Dispose previous handler to prevent duplicate triggers
    if (this.messageHandlerDisposable) {
      this.messageHandlerDisposable.dispose();
    }

    this.messageHandlerDisposable = host.onDidReceiveMessage(async (message) => {
      // Validate message structure
      if (!message || typeof message.type !== 'string') {
        this.vsCodeLogger.warn(`Rejected invalid message: ${message?.type}`);
        return;
      }

      switch (message.type) {
        case WebviewMessageType.PLUGIN_ERROR:
          // Error from plugin webview (postMessage from iframe)
          if (message.payload && typeof message.payload === 'object') {
            this.handleIframeError(message.payload as PluginError, filePath);
          }
          break;

        case WebviewMessageType.REQUEST_PLUGIN_DATA:
          // Plugin requests data via message passing
          this.handlePluginDataRequest(host);
          break;

        case WebviewMessageType.RETRY_VISUALIZATION:
          // Retry visualization
          await this.retryVisualization(host, filePath);
          break;

        case WebviewMessageType.COPY_STACK_TRACE:
          // Copy stack trace to clipboard
          if (typeof message.payload === 'string') {
            await vscode.env.clipboard.writeText(message.payload);
            vscode.window.showInformationMessage('Stack trace copied to clipboard');
          }
          break;

        case WebviewMessageType.OPEN_SETTINGS:
          // Header bar settings gear (loading, error, or success view)
          this.vsCodeLogger.debug('Opening Metadata Visualizer settings...');
          await vscode.commands.executeCommand('workbench.action.focusFirstEditorGroup');
          await vscode.commands.executeCommand(
            'workbench.action.openSettings',
            VisualizerConfigStore.getSettingsFilterQuery()
          );
          break;

        case WebviewMessageType.SUBMIT_EDIT:
          // Plugin handed us a vibe-edit request (prompt + selected elements).
          // Deliver it to the embedded coding agent via the AgentBridge.
          if (message.payload && typeof message.payload === 'object') {
            await this.handleSubmitEdit(message.payload as EditRequest);
          }
          break;

        default:
          this.vsCodeLogger.warn(`Rejected unknown message type: ${message.type}`);
          break;
      }
    });
  }

  /**
   * Handle plugin data request from webview
   * Sends stored plugin data context via postMessage
   * @private
   */
  private handlePluginDataRequest(host: WebviewHost): void {
    if (!this.currentPluginDataContext) {
      // Report error to ErrorManager to show error panel
      const error: PluginError = {
        category: ErrorCategory.Configuration,
        message: 'Plugin data context not available',
        context: {
          reason: 'currentPluginDataContext is null or undefined',
          hint: 'This typically happens when REQUEST_PLUGIN_DATA is sent before visualization completes',
        },
      };
      this.getErrorManager().reportError(error);

      // Send empty response to prevent plugin from hanging
      void host.postMessage({
        type: WebviewMessageType.PLUGIN_DATA_RESPONSE,
        payload: null,
      });
      return;
    }

    // Type guard: we've already checked currentPluginDataContext is not null/undefined
    const pluginDataContext = this.currentPluginDataContext;

    // Send plugin data response
    const response: PluginDataResponse = {
      data: pluginDataContext.data,
      context: {
        filePath: pluginDataContext.filePath,
        fileName: pluginDataContext.fileName,
      },
      fileId: pluginDataContext.fileId,
      selectableNodes: pluginDataContext.selectableNodes,
    };
    void host.postMessage({
      type: WebviewMessageType.PLUGIN_DATA_RESPONSE,
      payload: response,
    });
  }

  /**
   * Handle a vibe-edit request from the plugin webview.
   *
   * Validates the payload, then hands it to the AgentBridge which delivers it
   * to whatever coding agent the host embeds (chat.open → clipboard fallback).
   * @private
   */
  private async handleSubmitEdit(request: EditRequest): Promise<void> {
    if (typeof request.prompt !== 'string' || !Array.isArray(request.attachments)) {
      this.vsCodeLogger.warn('Rejected malformed SUBMIT_EDIT payload');
      return;
    }
    if (request.prompt.trim().length === 0) {
      vscode.window.showWarningMessage(
        'Enter a description of the change before sending to the agent.'
      );
      return;
    }

    if (!this.agentBridge) {
      this.agentBridge = new AgentBridge(this.vsCodeLogger);
    }

    this.telemetry.sendEvent('vibeEdit.submit', {
      attachmentCount: String(request.attachments.length),
    });

    const result = await this.agentBridge.submitEdit(request);
    this.vsCodeLogger.debug(
      `[VibeEdit] handoff delivered=${result.delivered} channel=${result.channel}`
    );
    this.telemetry.sendEvent('vibeEdit.handoff', {
      delivered: String(result.delivered),
      channel: result.channel,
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
      error.pluginId = plugin.metadata.id;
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

    // Re-visualize
    const documentUri = vscode.Uri.file(filePath);
    if (this.extensionUriVSCode) {
      await this.visualizeAndRender(documentUri, this.extensionUriVSCode);
    }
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

  // --- Session Tracking ---

  private startSession(filePath: string): void {
    try {
      const fileExtension = this.fileSystem.extname(filePath) || 'unknown';
      const plugin = this.pluginManager.findVisualizerPluginForFile(filePath);
      const pluginId = plugin?.metadata.id ?? 'unknown';
      const metadataType = plugin?.metadata.name ?? 'unknown';
      const autoLoad = this.configStore.get<boolean>('autoLoadVisualization', false);

      this.session = {
        sessionId: generateSessionId(),
        startTime: Date.now(),
        currentFilePath: filePath,
        currentFileExtension: fileExtension,
        currentPluginId: pluginId,
        currentFileStartTime: Date.now(),
        filesVisualized: new Set([filePath]),
      };

      this.telemetry.sendEvent('session.started', {
        sessionId: this.session.sessionId,
        fileExtension,
        metadataType,
        pluginId,
        autoLoadVisualization: String(autoLoad ?? false),
      });
    } catch (error) {
      this.vsCodeLogger.warn('[Telemetry] Failed to send session.started event:', error);
    }
  }

  private endSession(endReason: 'panelClosed' | 'extensionDeactivated'): void {
    if (!this.session) {
      return;
    }
    try {
      this.telemetry.sendEvent(
        'session.ended',
        {
          sessionId: this.session.sessionId,
          endReason,
        },
        {
          sessionDurationMs: Date.now() - this.session.startTime,
          filesVisualized: this.session.filesVisualized.size,
        }
      );
    } catch (error) {
      this.vsCodeLogger.warn('[Telemetry] Failed to send session.ended event:', error);
    }
    this.session = undefined;
    this.panelMoveTracked = false;
  }

  private trackPanelLayout(host: WebviewHost): void {
    if (this.panelMoveTracked) {
      return;
    }
    this.panelMoveTracked = true;

    try {
      let previousColumn = host.getPanel().viewColumn;

      host.getPanel().onDidChangeViewState((e) => {
        try {
          const newColumn = e.webviewPanel.viewColumn;
          if (previousColumn && newColumn && newColumn !== previousColumn) {
            const nonEmptyGroups = vscode.window.tabGroups.all.filter(
              (g) => g.tabs.length > 0
            ).length;
            this.telemetry.sendEvent('panel.moved', {
              sessionId: this.session?.sessionId ?? 'unknown',
              fromColumn: String(previousColumn),
              toColumn: String(newColumn),
              totalEditorGroups: String(nonEmptyGroups),
            });
            previousColumn = newColumn;
          }
        } catch (error) {
          this.vsCodeLogger.warn('[Telemetry] Failed to send panel.moved event:', error);
        }
      });
    } catch (error) {
      this.vsCodeLogger.warn('[Telemetry] Failed to setup panel layout tracking:', error);
    }
  }

  private trackFileVisualized(filePath: string, fileExtension: string, pluginId: string): void {
    if (!this.session) {
      return;
    }
    try {
      const isFileSwitch = this.session.currentFilePath !== filePath;
      if (isFileSwitch) {
        this.telemetry.sendEvent(
          'session.fileSwitch',
          {
            sessionId: this.session.sessionId,
            previousFileExtension: this.session.currentFileExtension,
            newFileExtension: fileExtension,
            previousPluginId: this.session.currentPluginId,
            newPluginId: pluginId,
          },
          {
            timeOnPreviousFileMs: Date.now() - this.session.currentFileStartTime,
          }
        );

        this.session.currentFilePath = filePath;
        this.session.currentFileExtension = fileExtension;
        this.session.currentPluginId = pluginId;
        this.session.currentFileStartTime = Date.now();
      }
      this.session.filesVisualized.add(filePath);
    } catch (error) {
      this.vsCodeLogger.warn('[Telemetry] Failed to track file visualized:', error);
    }
  }

  /**
   * Dispose resources
   */
  override dispose(): void {
    // Unsubscribe from error events
    if (this.errorListenerUnsubscribe) {
      this.errorListenerUnsubscribe();
    }
    if (this.messageHandlerDisposable) {
      this.messageHandlerDisposable.dispose();
    }
    this.disposeVizFileWatcher();
    super.dispose();
  }
}
