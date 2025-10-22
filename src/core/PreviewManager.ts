/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import * as vscode from 'vscode';
import * as path from 'path';
import { VisualizationContext } from '../sdk/types/VisualizationContext';
import { VisualizationMode } from '../sdk/types/VisualizationMode';
import { PluginManager } from './PluginManager';
import { WebviewHost } from './WebviewHost';
import { Logger } from '../sdk/utils/logger';
import { VSCodeHelpers } from '../sdk/utils/vscodeHelpers';
import { VisualizerModeFactory, ChromeOptions } from './modes';

/**
 * Manages preview generation using registered plugins
 * Orchestrates the visualization process
 */
export class PreviewManager {
  private pluginManager: PluginManager;
  private context: vscode.ExtensionContext;
  private logger: Logger;

  constructor(context: vscode.ExtensionContext, pluginManager: PluginManager) {
    this.context = context;
    this.pluginManager = pluginManager;
    this.logger = new Logger('PreviewManager');
  }

  /**
   * Show preview for a file with optional mode
   * @param documentUri URI of the document to visualize
   * @param extensionUri URI of the extension
   * @param mode Visualization mode (if not provided, reads from configuration)
   */
  async showPreview(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri,
    mode?: VisualizationMode
  ): Promise<void> {
    const filePath = documentUri.fsPath;
    
    // If mode not explicitly provided, read from configuration
    if (mode === undefined) {
      const config = vscode.workspace.getConfiguration('salesforce-metadata-visualizer');
      const configMode = config.get<string>('mode', 'proCode');
      mode = configMode === 'easyMode' ? VisualizationMode.EASY_MODE : VisualizationMode.PRO_CODE;
      this.logger.debug(`Mode read from configuration: ${configMode} → ${mode}`);
    }
    
    this.logger.info(`Showing preview for: ${filePath} (mode: ${mode})`);

    // Find appropriate plugin
    const plugin = this.pluginManager.findPluginForFile(filePath);

    if (!plugin) {
      this.logger.warn('No plugin found for file type');
      const host = WebviewHost.currentPanel;
      if (host) {
        host.showUnsupported();
      }
      return;
    }

    this.logger.info(`Using plugin: ${plugin.metadata.name} (${plugin.metadata.id})`);

    // Get mode implementation to determine ViewColumn and panel options
    const modeImpl = VisualizerModeFactory.getMode(mode);
    const viewColumn = modeImpl.getViewColumn();
    const panelOptions = modeImpl.getPanelOptions();

    // Create or show webview host with mode-specific settings
    const host = WebviewHost.createOrShow(extensionUri, viewColumn, panelOptions);
    host.showLoading();

    try {
      // Parse metadata
      this.logger.debug('Parsing metadata...');
      const data = await plugin.parser.parse(filePath);

      // Validate data (if validator is provided)
      if (plugin.parser.validate) {
        const validation = plugin.parser.validate(data);
        if (!validation.valid) {
          this.logger.warn('Validation errors found:', validation.errors);
          if (validation.errors && validation.errors.length > 0) {
            VSCodeHelpers.showWarning(
              `Validation errors in ${path.basename(filePath)}: ${validation.errors[0].message}`
            );
          }
        }
        if (validation.warnings && validation.warnings.length > 0) {
          this.logger.debug('Validation warnings:', validation.warnings);
        }
      }

      // Create visualization context (with mode)
      const vizContext: VisualizationContext = {
        filePath,
        fileName: path.basename(filePath),
        extensionUri,
        workspaceUri: vscode.workspace.workspaceFolders?.[0]?.uri,
        panel: host.getPanel(),
        extensionContext: this.context,
        theme: VSCodeHelpers.getCurrentTheme(),
        config: VSCodeHelpers.getConfiguration('salesforceMetadataVisualizer'),
        mode,
      };

      // 1. Generate visualization from plugin
      this.logger.debug('Generating plugin visualization...');
      const pluginHTML = await plugin.renderer.render(data, vizContext);

      // 2. Query actions from renderer (if supported)
      let actions = undefined;
      if (typeof plugin.renderer.getActions === 'function') {
        this.logger.debug('Querying actions from renderer...');
        actions = plugin.renderer.getActions(data, vizContext);
        this.logger.debug(`Actions configured: ${actions.headerActions.length} header, ${actions.footerActions.length} footer`);
      }

      // 2. Check if plugin provides getStyles() and getScripts() methods
      let completeHTML: string;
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
          actions, // Pass actions to mode
        };
        completeHTML = modeImpl.applyChrome(pluginContent, chromeOptions);
      } else {
        // Legacy plugin - render directly without mode wrapping
        this.logger.debug('Legacy plugin (no split rendering), rendering directly...');
        completeHTML = pluginHTML;
      }

      // 3. Show in host
      this.logger.debug('Showing visualization in webview host...');
      host.showContent(plugin.metadata.id, completeHTML);

      // Setup message handler for webview messages
      host.onDidReceiveMessage(async (message) => {
        this.logger.debug('Received message from webview:', message.command);
        try {
          // Handle visualizer action commands
          if (message.command === 'visualizerAction') {
            await this.handleVisualizerAction(message.payload, plugin, data, vizContext);
            return;
          }

          // Delegate to plugin's custom message handler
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

      this.logger.success('Preview shown successfully');
    } catch (error) {
      this.logger.error(`Error in plugin ${plugin.metadata.id}:`, error);
      VSCodeHelpers.showError(
        `Failed to visualize ${plugin.metadata.name}: ${error instanceof Error ? error.message : String(error)}`
      );
      host.showError(error instanceof Error ? error.message : String(error));
    }
  }

  /**
   * Check if file is supported by any plugin
   */
  isSupportedFile(filePath: string): boolean {
    return this.pluginManager.isSupportedFile(filePath);
  }

  /**
   * Get list of supported file patterns
   */
  getSupportedFilePatterns(): string[] {
    return this.pluginManager.getSupportedFilePatterns();
  }

  /**
   * Refresh preview for current file
   */
  async refreshPreview(extensionUri: vscode.Uri): Promise<void> {
    const activeEditor = VSCodeHelpers.getActiveEditor();
    if (activeEditor && this.isSupportedFile(activeEditor.document.fileName)) {
      await this.showPreview(activeEditor.document.uri, extensionUri);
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

  /**
   * Handle visualizer action invoked from webview
   */
  private async handleVisualizerAction(
    payload: any,
    plugin: any,
    data: any,
    context: VisualizationContext
  ): Promise<void> {
    const { actionId } = payload;
    this.logger.debug(`Handling visualizer action: ${actionId}`);

    try {
      // Get actions from renderer
      if (typeof plugin.renderer.getActions === 'function') {
        const actions = plugin.renderer.getActions(data, context);
        const allActions = [...actions.headerActions, ...actions.footerActions];

        // Find the action by ID
        const action = allActions.find((a: any) => a.id === actionId);

        if (action && typeof action.handler === 'function') {
          this.logger.debug(`Executing action handler for: ${actionId}`);
          await action.handler(context);
          this.logger.success(`Action ${actionId} executed successfully`);
        } else {
          this.logger.warn(`Action handler not found for: ${actionId}`);
        }
      }
    } catch (error) {
      this.logger.error(`Error executing action ${actionId}:`, error);
      VSCodeHelpers.showError(
        `Failed to execute action: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
}
