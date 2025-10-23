/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import * as vscode from 'vscode';
import * as path from 'path';
import {
  VisualizationEngine,
  VisualizationResult,
  VisualizationContext,
  PluginManager,
  IPlatformContext,
  Logger,
  VisualizerActionConfig,
} from 'salesforce-metadata-visualizer';
import { VSCodeHelpers } from '../utils/vscodeHelpers';
import { VisualizationMode } from '../types/VisualizationMode';
import { WebviewHost } from './WebviewHost';
import { VisualizerModeFactory, ChromeOptions } from './modes';

/**
 * VS Code-specific visualization engine
 * Extends base VisualizationEngine with VS Code rendering capabilities
 *
 * Responsibilities:
 * - Delegates parsing/validation to base VisualizationEngine
 * - Handles VS Code-specific rendering (webviews, modes, chrome)
 * - Manages WebviewHost lifecycle
 * - Handles webview messaging
 */
export class VSCodeVisualizationEngine extends VisualizationEngine {
  private extensionContext: vscode.ExtensionContext;
  private logger: Logger;

  constructor(
    context: IPlatformContext,
    pluginManager: PluginManager,
    extensionContext: vscode.ExtensionContext
  ) {
    super(context, pluginManager);
    this.extensionContext = extensionContext;
    this.logger = new Logger('VSCodeVisualizationEngine');
  }

  /**
   * Visualize and render to VS Code webview
   *
   * This is the main entry point for VS Code visualization.
   * It orchestrates the entire flow from parsing to rendering.
   *
   * @param documentUri URI of the document to visualize
   * @param extensionUri URI of the extension
   * @param mode Visualization mode (defaults to PRO_CODE)
   */
  async visualizeAndRender(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri,
    mode: VisualizationMode = VisualizationMode.PRO_CODE
  ): Promise<void> {
    const filePath = documentUri.fsPath;
    this.logger.info(`Visualizing and rendering: ${filePath} (mode: ${mode})`);

    // Get mode implementation to determine ViewColumn and panel options
    const modeImpl = VisualizerModeFactory.getMode(mode);
    const viewColumn = modeImpl.getViewColumn();
    const panelOptions = modeImpl.getPanelOptions();

    // Create or show webview host with mode-specific settings
    const host = WebviewHost.createOrShow(extensionUri, filePath, viewColumn, panelOptions);
    host.showLoading();

    try {
      // 1. Parse and validate using base VisualizationEngine (platform-agnostic)
      this.logger.debug('Parsing and validating metadata...');
      const result = await super.visualize(filePath);

      // 2. Render to VS Code webview (platform-specific)
      await this.renderToWebview(result, extensionUri, mode, host);

      this.logger.success('Visualization rendered successfully');
    } catch (error) {
      this.handleRenderError(error, host);
    }
  }

  /**
   * Render to an existing custom editor webview panel (Easy Mode)
   * This uses the provided webviewPanel instead of creating a new one.
   * 
   * @param documentUri URI of the document to visualize
   * @param extensionUri Extension's URI for loading resources
   * @param webviewPanel The existing webview panel from CustomTextEditorProvider
   * @param mode Visualization mode (should be EASY_MODE)
   */
  async renderToCustomEditor(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri,
    webviewPanel: vscode.WebviewPanel,
    mode: VisualizationMode
  ): Promise<void> {
    const filePath = documentUri.fsPath;
    this.logger.info(`Rendering to custom editor: ${filePath} (mode: ${mode})`);

    // Wrap the existing panel in a WebviewHost
    const host = WebviewHost.fromExisting(webviewPanel, extensionUri, filePath);

    try {
      // 1. Parse and validate using base VisualizationEngine (platform-agnostic)
      this.logger.debug('Parsing and validating metadata...');
      const result = await super.visualize(filePath);

      // 2. Render to VS Code webview (platform-specific)
      await this.renderToWebview(result, extensionUri, mode, host);

      this.logger.success('Visualization rendered to custom editor successfully');
    } catch (error) {
      this.handleRenderError(error, host);
      throw error;
    }
  }

  /**
   * Render visualization result to VS Code webview
   * @private
   */
  private async renderToWebview(
    result: VisualizationResult,
    extensionUri: vscode.Uri,
    mode: VisualizationMode,
    host: WebviewHost
  ): Promise<void> {
    const { plugin, data, validation, filePath } = result;

    this.logger.info(`Using plugin: ${plugin.metadata.name} (${plugin.metadata.id})`);

    // Show validation warnings if any
    if (validation && !validation.valid) {
      this.logger.warn('Validation errors found:', validation.errors);
      if (validation.errors && validation.errors.length > 0) {
        VSCodeHelpers.showWarning(
          `Validation errors in ${path.basename(filePath)}: ${validation.errors[0].message}`
        );
      }
    }
    if (validation && validation.warnings && validation.warnings.length > 0) {
      this.logger.debug('Validation warnings:', validation.warnings);
    }

    // Create visualization context (with mode)
    const workspaceUri = vscode.workspace.workspaceFolders?.[0]?.uri;

    // Try to get workspace from current file if workspace folders is empty
    let workspacePath = workspaceUri?.fsPath;
    if (!workspacePath) {
      // Fallback: use the directory containing the current file
      workspacePath = path.dirname(filePath);
    }

    const vizContext: VisualizationContext = {
      filePath,
      fileName: path.basename(filePath),
      extensionUri: extensionUri.toString(),
      workspaceUri: workspacePath,
      theme: VSCodeHelpers.getCurrentTheme(),
      config: VSCodeHelpers.getConfiguration('salesforceMetadataVisualizer').get('') || {},
      platformData: {
        mode,
        panel: host.getPanel(),
        extensionContext: this.extensionContext,
        extensionUri: extensionUri, // Keep VS Code Uri for platform-specific code
        workspaceUri: workspaceUri,
      },
    };

    // Generate visualization from plugin
    this.logger.debug('Generating plugin visualization...');
    const pluginHTML = await plugin.renderer.render(data, vizContext);

    // Check if plugin provides getStyles() and getScripts() methods
    let completeHTML: string;
    let actions: VisualizerActionConfig | undefined; // Declare at function level for message handler access
    const hasGetStyles = typeof plugin.renderer.getStyles === 'function';
    const hasGetScripts = typeof plugin.renderer.getScripts === 'function';

    if (hasGetStyles && hasGetScripts) {
      // Plugin supports split rendering - use mode wrapping
      this.logger.debug('Plugin supports split rendering, applying mode chrome...');

      const pluginContent = pluginHTML; // Content from render()
      const pluginCss = plugin.renderer.getStyles!();
      const pluginScripts = plugin.renderer.getScripts!();

      this.logger.debug(
        `Plugin provides ${pluginCss.length} bytes of CSS and ${pluginScripts.length} bytes of JavaScript`
      );

      // Get the mode implementation
      const modeImpl = VisualizerModeFactory.getMode(mode);

      // Get actions from renderer if available
      if (typeof plugin.renderer.getActions === 'function') {
        actions = plugin.renderer.getActions(data, vizContext);
      }

      // Apply mode-specific chrome around plugin content
      const chromeOptions: ChromeOptions = {
        theme: vizContext.theme,
        pluginName: plugin.metadata.name,
        pluginId: plugin.metadata.id,
        filePath,
        extensionResourceUri: extensionUri,
        enableModeToggle: false,
        customCss: pluginCss,
        customScripts: pluginScripts,
        actions,
      };
      completeHTML = modeImpl.applyChrome(pluginContent, chromeOptions);
    } else {
      // Legacy plugin - render directly without mode wrapping
      this.logger.debug('Legacy plugin (no split rendering), rendering directly...');
      completeHTML = pluginHTML;
    }

    // Show in host
    this.logger.debug('Showing visualization in webview host...');
    host.showContent(plugin.metadata.id, completeHTML);

    // Setup message handler for webview messages
    host.onDidReceiveMessage(async (message) => {
      this.logger.debug('Received message from webview:', message.command);
      try {
        // Handle visualizer action messages
        if (message.command === 'visualizerAction') {
          const actionId = message.payload?.actionId;
          
          // Get actions from renderer
          if (actions && typeof plugin.renderer.getActions === 'function') {
            const allActions = [...actions.headerActions, ...actions.footerActions];
            const action = allActions.find(a => a.id === actionId);
            
            if (action && typeof action.handler === 'function') {
              await action.handler(vizContext);
            } else {
              this.logger.warn(`No handler found for action: ${actionId}`);
            }
          }
          return;
        }

        // Delegate other messages to plugin
        if (plugin.handleMessage) {
          const response = await plugin.handleMessage(message);
          if (response) {
            host.postMessage({
              command: 'response',
              requestId: message.payload?.requestId,
              data: response,
            });
          }
        }
      } catch (error) {
        this.logger.error('Error handling message:', error);
        host.postMessage({
          command: 'error',
          requestId: message.payload?.requestId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    });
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
   * Refresh preview for current active file
   */
  async refreshPreview(extensionUri: vscode.Uri): Promise<void> {
    const activeEditor = VSCodeHelpers.getActiveEditor();
    if (activeEditor && this.canVisualize(activeEditor.document.fileName)) {
      await this.visualizeAndRender(activeEditor.document.uri, extensionUri);
    }
  }

  /**
   * Close preview panel
   */
  closePreview(): void {
    const host = WebviewHost.currentPanel;
    if (host) {
      host.dispose();
    }
  }
}
