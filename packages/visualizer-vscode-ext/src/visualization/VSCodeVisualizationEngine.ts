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
  RegisteredPlugin,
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
} from '@salesforce/metadata-core-sdk';
import { VSCodeHelpers } from '../utils/vscodeHelpers';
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
    filePath?: string;
    fileName?: string;
    fileId: string;
  };
  private messageHandlerDisposable?: vscode.Disposable;
  private errorListenerUnsubscribe?: () => void;
  /**
   * True while the singleton panel currently has an in-memory payload preview
   * PAINTED on screen (from {@link visualizeDataAndRender}) rather than a file
   * view. Purely descriptive of what's on screen right now — an error paint
   * (see {@link showErrorPanel}) also flips this false, since an error view is
   * never a payload preview either. Nothing gates on this to decide what to
   * retry; see {@link currentPreviewPluginId} for that.
   *
   * The flag is tied to the PAINT, not to render start order: it is written from
   * the thing actually shown, synchronously at every paint site — `false` when a
   * file-side view, the unsupported-file template, the unsaved-changes template,
   * or an error view is painted, and `true` when a payload preview is painted.
   * Because file and payload renders race and neither is cancellable, only the
   * last paint reflects what is on screen; keying the flag off the paint (rather
   * than a start-order token) keeps it in sync with the panel for every
   * interleaving — a render that starts earlier but paints later still wins.
   */
  private lastRenderWasPayload = false;
  /**
   * Id of the plugin whose payload preview is the "current" one to retry, or
   * `undefined` if none. Unlike {@link lastRenderWasPayload}, this is NOT reset
   * by an error paint — it survives a failed render so {@link retryVisualization}
   * can still re-invoke the same plugin/payload from {@link lastPayloadRenderByPlugin}.
   * Cleared only when superseded (a file paint actually reaches the screen) or the
   * panel closes (see {@link registerPanelDisposeHook}).
   */
  private currentPreviewPluginId?: string;
  /** Last raw payload passed to {@link visualizeDataAndRender}, keyed by plugin id — the retry source for {@link currentPreviewPluginId}. */
  private lastPayloadRenderByPlugin = new Map<string, unknown>();
  /**
   * The WebviewHost the engine's `onDidDispose` cleanup is currently attached to.
   * Used to attach that hook exactly once per panel (see
   * {@link registerPanelDisposeHook}) instead of once per render.
   */
  private disposeHookAttachedFor?: WebviewHost;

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

    // Handle unsupported files by showing the template. This paints a file-side view
    // and returns before displayVisualization, so clear the preview flag here too:
    // painting the unsupported template over a prior payload preview means the panel
    // no longer shows the preview.
    if (!this.canVisualize(filePath)) {
      this.lastRenderWasPayload = false;
      await this.handleUnsupportedFile(host, filePath);
      return;
    }

    // The dirty-file template is likewise a file-side paint that short-circuits before
    // displayVisualization, so it clears the preview flag at its paint too.
    if (await this.isDocumentDirty(filePath)) {
      this.lastRenderWasPayload = false;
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
   * Whether the singleton panel currently has an in-memory payload preview
   * painted on screen right now (not: whether one is "active" or retryable —
   * see {@link currentPreviewPluginId} for that). File activity (tab-switch,
   * save) is never gated on this; an abandoned preview is cached and
   * recoverable rather than protected from being replaced.
   */
  get isShowingPayloadPreview(): boolean {
    return this.lastRenderWasPayload;
  }

  /**
   * Attach the engine's panel-disposal cleanup to `host` exactly once per panel.
   *
   * {@link displayVisualization} runs on every render against a reused singleton
   * panel, so registering `onDidDispose` there stacked one listener per render.
   * This guards on host identity so the cleanup is wired only when a fresh panel
   * is in play, covering both the file path and the payload create path.
   *
   * The single-slot {@link disposeHookAttachedFor} guard assumes a single active
   * host — correct for the active Pro-Code singleton (one panel at a time). If the
   * dormant Easy-Mode `WebviewHost.fromExisting` path is ever re-enabled and two
   * hosts can be live at once, this would need to track per-host attachment (e.g. a
   * Set) to avoid re-stacking a dispose hook on a second host.
   */
  private registerPanelDisposeHook(host: WebviewHost): void {
    if (this.disposeHookAttachedFor === host) {
      return;
    }
    this.disposeHookAttachedFor = host;
    host.getPanel().onDidDispose(() => {
      this.activeVizPaths = [];
      // The panel is gone, so it no longer shows a payload preview; clear the flag,
      // and nothing is retryable anymore either — drop the cache entirely.
      this.lastRenderWasPayload = false;
      this.currentPreviewPluginId = undefined;
      this.lastPayloadRenderByPlugin.clear();
      this.disposeHookAttachedFor = undefined;
      this.endSession('panelClosed');
    });
  }

  /**
   * Visualize and display an in-memory payload in the singleton VS Code webview.
   *
   * The by-id, no-file counterpart to {@link visualizeAndRender}: instead of a
   * document URI, the caller hands over a raw payload and the id of the plugin
   * that should render it. Selection + parsing happen in-memory via the
   * framework's {@link VisualizationEngine.visualizeData} (which routes to the
   * plugin's `parseContent` hook). The same singleton panel is reused — created
   * with an empty file path so `WebviewHost.createOrShow` reuses the existing
   * panel without keying off a file — and repainted in place per call.
   *
   * `lastRenderWasPayload` is set to `true` from within {@link displayVisualization}
   * (keyed off the painted result's `target.kind`), so it flips only after a
   * successful paint — a failure leaves it untouched (already `false`, or `true`
   * from a still-showing prior payload paint that this failed attempt didn't
   * repaint over). `currentPreviewPluginId`/`lastPayloadRenderByPlugin`, by
   * contrast, are set here unconditionally (success or failure) so a retry after
   * a failed first attempt still has something to retry.
   *
   * @param raw - The in-memory payload to visualize
   * @param extensionUri - URI of the extension (for webview resource roots)
   * @param options.pluginId - Id of the plugin that should render the payload
   * @returns `{ status: 'ok' }` on a successful paint, or `{ status: 'error', error }`
   * if the framework reported an error (already routed to the ErrorManager either way —
   * this return value lets callers like the `showVisualizerData` command surface a
   * structured success/failure signal without needing their own error-listener).
   */
  async visualizeDataAndRender(
    raw: unknown,
    extensionUri: vscode.Uri,
    options: { pluginId: string }
  ): Promise<{ status: 'ok' | 'error'; error?: PluginError }> {
    const { pluginId } = options;
    this.vsCodeLogger.info(`Visualizing in-memory payload with plugin: ${pluginId}`);

    // GUARDRAIL: do NOT set lastRenderWasPayload=true here (synchronously at the top).
    // The flag is written from the PAINT inside displayVisualization (from the empty
    // filePath), so it only flips true AFTER a successful render — a mid-flight failure
    // or a concurrent file render that paints later leaves the guard in sync with what
    // is actually on screen. See VSCodeVisualizationEngine.payload.test.ts ("true only
    // AFTER a successful render" + "does not enter payload-preview mode ... when
    // rendering fails" + the paint-order race tests).

    // Unlike lastRenderWasPayload, these ARE set unconditionally up front: a failed
    // first attempt still needs to be retryable as a payload, not silently dropped.
    this.currentPreviewPluginId = pluginId;
    this.lastPayloadRenderByPlugin.set(pluginId, raw);

    // Store VS Code extensionUri for use in asset path conversion
    this.extensionUriVSCode = extensionUri;

    // Find React builds directory for localResourceRoots (same as the file path;
    // required before creating the WebviewHost so CSP/localResourceRoots allow assets).
    const pluginsReactBuildUri = await this.findPluginsReactBuildUri();

    // Track whether a new panel is being created (for session tracking), same as
    // the file path — must be read BEFORE createOrShow, which creates the instance.
    const hadExistingPanel = WebviewHost.currentPanel !== undefined;

    // Reuse the singleton panel. Empty file path ⇒ createOrShow reuses the
    // existing panel without keying off a file (no per-payload panel).
    const modeImpl = VisualizerModeFactory.getMode(VisualizationMode.PRO_CODE);
    const panelOptions = modeImpl.getPanelOptions();
    const host = WebviewHost.createOrShow(extensionUri, '', panelOptions, pluginsReactBuildUri);

    this.currentHost = host;
    // Header uses the plugin's display name (there's no file to name it after);
    // set before any paint so it's correct even if this attempt fails and shows
    // an error panel, not just on a successful render.
    const pluginDisplayName = this.pluginManager.getVisualizerPluginById(pluginId)?.metadata.name;
    host.setCurrentFile(pluginDisplayName ?? pluginId);
    this.setupPostMessageHandlers(host, '');

    // Start a new session if this is a fresh panel (not reused), same as the file
    // path, so a payload-first panel's telemetry isn't a permanent no-op.
    if (!hadExistingPanel) {
      this.startSession('', this.pluginManager.getVisualizerPluginById(pluginId));
      setTimeout(() => this.trackPanelLayout(host), 200);
    }

    host.showLoading('Loading visualization...');

    // Framework parses the payload in-memory and renders, returning an outcome
    // object rather than throwing; route a returned error through the
    // ErrorManager to reuse the existing error panel, matching the file path.
    const outcome = await this.visualizeData(raw, pluginId);
    if (outcome.error) {
      this.vsCodeLogger.error('In-memory visualization failed:', outcome.error);
      this.getErrorManager().reportError(outcome.error);
      return { status: 'error', error: outcome.error };
    }
    const result: VisualizationResult = outcome.result!;

    // displayVisualization sets lastRenderWasPayload from the painted result's empty
    // filePath, so the preview flag flips true here as part of the paint — no separate
    // deferred write, and a later file paint still wins.
    await this.displayVisualization(result, host);
    this.vsCodeLogger.success('In-memory visualization displayed successfully');
    return { status: 'ok' };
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
    const { plugin, rendered, validation, target, data } = result;
    const filePath = target.kind === 'file' ? target.filePath : '';

    const metadata = plugin.metadata;
    this.vsCodeLogger.info(`Using plugin: ${metadata.name} (${metadata.id})`);

    // fileId is computed here (pure, no shared state), but the write to
    // currentPluginDataContext itself is deferred until immediately after the
    // paint (mega-(a)) — see the atomic write below, alongside lastRenderWasPayload.
    const timestamp = Date.now();
    const fileId =
      target.kind === 'file'
        ? `${target.filePath}_${timestamp}`
        : `${target.pluginId}_${timestamp}`;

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

    // Everything below is written synchronously with the paint, not before it
    // (mega-(a)): two interleaved displayVisualization calls race on their async
    // work above (processReactAppHtml), so only the state written here, right
    // after the paint that actually reached the screen, can be trusted to match
    // what is on screen for every interleaving.
    this.currentPluginDataContext = {
      data,
      filePath: target.kind === 'file' ? target.filePath : undefined,
      fileName: target.kind === 'file' ? this.fileSystem.basename(target.filePath) : undefined,
      fileId,
    };

    // Tie the preview flag to what was just PAINTED: a payload render carries
    // `target.kind === 'payload'` (no backing file — a type-level fact instead of
    // the old filePath === '' sentinel), a file render carries `target.kind === 'file'`.
    // Writing it here — not from a start-order token — keeps flag-order === paint-order
    // for every file/payload interleaving, so the last paint always wins (a render
    // that started earlier but paints later can't desync it).
    this.lastRenderWasPayload = target.kind === 'payload';

    if (target.kind === 'payload') {
      // Restore the retry target at the paint, the same way lastRenderWasPayload
      // is restored above: a payload that started before a file paint but PAINTS
      // LAST is genuinely back on screen and must be retryable again, even if an
      // intervening file paint had cleared it below.
      this.currentPreviewPluginId = target.pluginId;
      this.lastPayloadRenderByPlugin.set(target.pluginId, target.raw);
    }

    // A payload preview has no backing file; leave activeVizPaths empty so
    // file-change/save listeners never treat it as a file being watched.
    if (target.kind === 'file') {
      this.activeVizPaths = [target.filePath];

      if (plugin?.parser.getVizDependentFilePaths) {
        const dependentPaths = await plugin?.parser?.getVizDependentFilePaths(target.filePath);
        if (dependentPaths) {
          this.activeVizPaths.push(...dependentPaths);
        }
      }

      // A file paint supersedes any pending payload preview: nothing left to
      // retry as a payload once a file is genuinely on screen. A payload that
      // paints later still restores this — see the `target.kind === 'payload'`
      // branch above.
      if (this.currentPreviewPluginId) {
        this.lastPayloadRenderByPlugin.delete(this.currentPreviewPluginId);
        this.currentPreviewPluginId = undefined;
      }
    }

    // Track file switch within the same session
    this.trackFileVisualized(
      filePath,
      this.fileSystem.extname(filePath) || 'unknown',
      pluginId ?? 'unknown'
    );

    // Clear active path and end session when the host is disposed. Registered once
    // per panel (not per render) so dispose listeners don't stack on the singleton.
    this.registerPanelDisposeHook(host);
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

    // This paint bypasses displayVisualization, so the paint-based flag must be
    // updated here too: an error view is never a payload preview, regardless of
    // what was painted immediately before it (mega-(i)). Does NOT touch
    // currentPreviewPluginId — that survives an error paint so retryVisualization
    // still knows which plugin's payload to retry.
    this.lastRenderWasPayload = false;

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
    };
    void host.postMessage({
      type: WebviewMessageType.PLUGIN_DATA_RESPONSE,
      payload: response,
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
   *
   * Branches on {@link currentPreviewPluginId}, not {@link isShowingPayloadPreview}:
   * this always runs from the error template's Retry button, i.e. always AFTER
   * {@link showErrorPanel} has already painted the error and flipped
   * `isShowingPayloadPreview` false — that flag can never distinguish "retrying a
   * payload" from "retrying a file" here. `currentPreviewPluginId` is the field
   * that survives the error paint for exactly this purpose ([3765220575]).
   * @private
   */
  private async retryVisualization(host: WebviewHost, filePath: string): Promise<void> {
    this.vsCodeLogger.info('Retrying visualization...');

    if (this.currentPreviewPluginId && this.extensionUriVSCode) {
      const raw = this.lastPayloadRenderByPlugin.get(this.currentPreviewPluginId);
      await this.visualizeDataAndRender(raw, this.extensionUriVSCode, {
        pluginId: this.currentPreviewPluginId,
      });
      return;
    }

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

  /**
   * @param filePath File being visualized, or `''` for a payload-first panel
   * (matching the `''` sentinel {@link displayVisualization} already uses for a
   * payload target's local `filePath`).
   * @param pluginOverride When set (the payload path, which has no file to resolve
   * a plugin from), used instead of {@link PluginManager.findVisualizerPluginForFile}.
   */
  private startSession(filePath: string, pluginOverride?: RegisteredPlugin<unknown>): void {
    try {
      const fileExtension = pluginOverride
        ? 'payload'
        : this.fileSystem.extname(filePath) || 'unknown';
      const plugin = pluginOverride ?? this.pluginManager.findVisualizerPluginForFile(filePath);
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
    super.dispose();
  }
}
