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
  IPlatformContext,
  Logger,
} from 'salesforce-metadata-visualizer-core';
import { VSCodeHelpers } from '../utils/vscodeHelpers';
import { VisualizationMode } from '../types/VisualizationMode';
import { WebviewHost } from './webview/WebviewHost';
import { VisualizerModeFactory } from './modes';

/**
 * VS Code-specific visualization engine
 * Extends base VisualizationEngine with VS Code display capabilities
 *
 * Responsibilities:
 * - Delegates complete visualization lifecycle (parsing, validation, rendering) to base VisualizationEngine
 * - Handles VS Code-specific display (webviews, panels)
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
   * Visualize and display in VS Code webview
   *
   * This is the main entry point for VS Code visualization.
   * Framework handles parsing, validation, and rendering.
   * Platform layer only handles display.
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

    // Create or wrap WebviewHost based on whether we have an existing panel
    let host: WebviewHost;
    if (existingPanel) {
      // Wrap the existing panel (typically for custom editors in Easy Mode)
      host = WebviewHost.fromExisting(existingPanel, extensionUri, filePath);
    } else {
      // Create or show new webview host with mode-specific settings
      const modeImpl = VisualizerModeFactory.getMode(mode);
      const viewColumn = modeImpl.getViewColumn();
      const panelOptions = modeImpl.getPanelOptions();
      host = WebviewHost.createOrShow(extensionUri, filePath, viewColumn, panelOptions);
      host.showLoading();
    }

    try {
      // Framework handles everything: parsing, validation, and rendering
      this.logger.debug(
        'Visualizing metadata (Framework handles parsing, validation, and rendering)...'
      );
      const result = await super.visualize(filePath);

      // Platform layer only handles display
      await this.displayVisualization(result, extensionUri, mode, host);

      this.logger.success('Visualization displayed successfully');
    } catch (error) {
      this.handleRenderError(error, host);
      // Re-throw if using existing panel (caller expects to handle it)
      if (existingPanel) {
        throw error;
      }
    }
  }

  /**
   * Display visualization result in VS Code webview
   *
   * Framework already rendered complete HTML, platform layer only handles display.
   * The HTML from renderer.render() already includes:
   * - <head> with stylesheets, meta tags
   * - <body> with visualization content
   * - <script> tags for JavaScript
   * - All external dependencies
   *
   * @private
   */
  private async displayVisualization(
    result: VisualizationResult,
    extensionUri: vscode.Uri,
    mode: VisualizationMode,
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

    // Framework already rendered complete HTML, platform just displays it
    // Platform can optionally optimize dependencies if metadata provided
    if (rendered.externalDependencies) {
      this.logger.debug('External dependencies metadata available for optimization');
      // Framework can deduplicate, add preconnects, optimize loading order
      // For now, just use the HTML as-is
    }

    // Display rendered HTML (framework already handled all rendering)
    this.logger.debug('Displaying rendered HTML in webview...');
    host.showContent(plugin.metadata.id, rendered.html);

    // Setup message handler for webview messages (platform-specific routing)
    host.onDidReceiveMessage(async (message) => {
      this.logger.debug('Received message from webview:', message.command);
      try {
        // Delegate messages to plugin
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
