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
import { IPlatformContext, Logger } from '@salesforce/metadata-core-sdk';
import { VSCodeHelpers } from '../utils/vscodeHelpers';
import { VisualizationMode } from '../types/VisualizationMode';
import { WebviewHost } from './webview/WebviewHost';
import { VisualizerModeFactory } from './modes';
import { VisualizerConfigStore } from '../utils/VisualizerConfigStore';

/**
 * Configuration for hot editing detection
 */
const HOT_EDITING_GRACE_PERIOD_MS = 2500; // Suppress errors for 2.5s after last save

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
   * Check if a file is in hot editing period (recent saves indicate active editing)
   *
   * @param filePath Path to check
   * @param lastSaveTimestamps Map of file paths to last save timestamps
   * @returns true if the file was saved recently (within grace period)
   */
  private isInHotEditingPeriod(
    filePath: string,
    lastSaveTimestamps?: Map<string, number>
  ): boolean {
    if (!lastSaveTimestamps) {
      return false;
    }

    const lastSaveTime = lastSaveTimestamps.get(filePath);
    if (!lastSaveTime) {
      return false;
    }

    const timeSinceLastSave = Date.now() - lastSaveTime;
    return timeSinceLastSave < HOT_EDITING_GRACE_PERIOD_MS;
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
   * @param lastSaveTimestamps Optional map of file paths to last save timestamps for hot editing detection
   */
  async visualizeAndRender(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri,
    mode: VisualizationMode = VisualizationMode.PRO_CODE,
    existingPanel?: vscode.WebviewPanel,
    lastSaveTimestamps?: Map<string, number>
  ): Promise<void> {
    const filePath = documentUri.fsPath;
    this.logger.info(
      `Visualizing and rendering: ${filePath} (mode: ${mode}${existingPanel ? ', using existing panel' : ''})`
    );

    // Create or wrap WebviewHost based on whether we have an existing panel
    let host: WebviewHost;
    if (existingPanel) {
      host = WebviewHost.fromExisting(existingPanel, extensionUri, filePath);
    } else {
      const modeImpl = VisualizerModeFactory.getMode(mode);
      const panelOptions = modeImpl.getPanelOptions();
      host = WebviewHost.createOrShow(extensionUri, filePath, panelOptions);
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

      // Platform layer only handles display
      await this.displayVisualization(result, host);

      this.logger.success('Visualization displayed successfully');
    } catch (error) {
      const isHotEditing = this.isInHotEditingPeriod(filePath, lastSaveTimestamps);
      this.handleRenderError(error, host, isHotEditing);
      // Re-throw if using existing panel (caller expects to handle it)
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
    host.showContent(rendered.html);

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
   * Handle rendering errors
   *
   * During hot editing periods (rapid saves), errors are logged but not displayed
   * to avoid showing transient parse errors from malformed intermediate states.
   *
   * @param error The error that occurred
   * @param host The webview host
   * @param isHotEditing Whether we're in a hot editing period (rapid saves)
   * @private
   */
  private handleRenderError(
    error: unknown,
    host: WebviewHost,
    isHotEditing: boolean = false
  ): void {
    this.logger.error('Error rendering visualization:', error);

    // Check if no plugin found
    if (error instanceof Error && error.message.includes('No visualizer plugin available')) {
      this.logger.warn('No plugin found for file type');
      host.showUnsupported();
      return;
    }

    // During hot editing period, suppress error display (keep showing loading state)
    if (isHotEditing) {
      this.logger.info('Suppressing error display during hot editing period');
      // Keep showing loading state instead of error
      // The error will be shown if parsing still fails after editing stabilizes
      return;
    }

    // After editing has stabilized, show errors normally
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
