/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import {
  IPlatformContext,
  PluginManager,
  PreviewEngine,
} from 'salesforce-metadata-visualizer-core';
import { WebviewHost } from './webview/WebviewHost';
import { PreviewMode } from '../types/PreviewMode';
import { PreviewModeFactory } from './modes';

// Re-export PreviewMode for backward compatibility
export { PreviewMode };

/**
 * Options for creating a preview
 */
export interface CreatePreviewOptions {
  mode?: PreviewMode;
  viewColumn?: vscode.ViewColumn;
  preserveFocus?: boolean;
  existingPanel?: vscode.WebviewPanel; // For custom editor (Easy Mode)
}

/**
 * VS Code-specific preview engine
 * Extends base PreviewEngine with VS Code-specific functionality for live component previews
 * Follows visualizer pattern: uses WebviewHost directly (no PreviewPanel wrapper)
 *
 * Responsibilities:
 * - Delegates parsing/validation/server management to base PreviewEngine
 * - Handles VS Code-specific rendering (panels, modes, hot reload UI)
 * - Manages WebviewHost lifecycle
 * - Handles VS Code-specific file watching and hot reload UI
 */
export class VSCodePreviewEngine extends PreviewEngine {
  private extensionContext: vscode.ExtensionContext;
  private activePreviews: Map<string, WebviewHost> = new Map();
  private isDisposed: boolean = false;

  constructor(
    platformContext: IPlatformContext,
    pluginManager: PluginManager,
    extensionContext: vscode.ExtensionContext
  ) {
    super(platformContext, pluginManager);
    this.extensionContext = extensionContext;

    platformContext.logger.info('VSCodePreviewEngine initialized');
  }

  /**
   * Create or show preview for a component file (follows visualizer pattern)
   *
   * VS Code-specific method that:
   * 1. Uses base PreviewEngine for platform-agnostic logic (parse, validate, generate URL)
   * 2. Creates VS Code webview using WebviewHost
   * 3. Sets up VS Code-specific hot reload UI
   *
   * @param documentUri URI of the component file
   * @param options Preview options
   * @returns WebviewHost instance
   */
  async createPreview(
    documentUri: vscode.Uri,
    options: CreatePreviewOptions = {}
  ): Promise<WebviewHost> {
    const filePath = documentUri.fsPath;
    this.context.logger.info(
      `Creating preview for: ${filePath}${options.existingPanel ? ' (using existing panel)' : ''}`
    );

    // Determine mode
    const mode = options.mode || this.getDefaultMode();
    const modeImpl = PreviewModeFactory.getMode(mode);

    let host: WebviewHost;

    if (options.existingPanel) {
      // Easy Mode: Wrap the existing custom editor panel (does NOT use singleton)
      host = WebviewHost.fromExisting(
        options.existingPanel,
        this.extensionContext.extensionUri,
        filePath
      );
    } else {
      // Pro Code: Create or show singleton WebviewHost (reuses same panel for all files)
      const existingPreview = this.activePreviews.get(filePath);
      if (existingPreview) {
        existingPreview.getPanel().reveal();
        return existingPreview;
      }

      const viewColumn = options.viewColumn || modeImpl.getViewColumn();
      const panelOptions = modeImpl.getPanelOptions();

      host = WebviewHost.createOrShow(
        this.extensionContext.extensionUri,
        filePath,
        viewColumn,
        panelOptions
      );
    }

    // Show loading screen immediately
    host.showLoading('Initializing preview server...');
    this.context.logger.info('[VSCodePreviewEngine] Preview webview created with loading screen');

    // Store preview (for Easy Mode custom editors too, so we can dispose them if needed)
    this.activePreviews.set(filePath, host);

    // Start server and generate preview URL in background
    // This allows the panel to appear immediately while server starts
    void (async () => {
      try {
        this.context.logger.info(
          '[VSCodePreviewEngine] Starting server and generating preview URL...'
        );

        // Use base PreviewEngine for platform-agnostic logic (parse, validate, server, URL)
        const result = await super.preview(filePath);
        const { plugin, data, previewUrl } = result;
        this.context.logger.info(`[VSCodePreviewEngine] Preview URL generated: ${previewUrl}`);

        // Render preview content using mode implementation
        if (!this.isDisposed && this.activePreviews.has(filePath)) {
          const html = modeImpl.applyChrome(previewUrl, {
            theme: this.getCurrentTheme(),
            componentName: this.getComponentName(filePath),
            pluginId: plugin.metadata.id,
            filePath,
            extensionResourceUri: this.extensionContext.extensionUri,
            previewUrl,
            enableModeToggle: false,
          });

          host.showContent(plugin.metadata.id, html);
          this.context.logger.info('[VSCodePreviewEngine] Preview content rendered');

          // Set up hot reload UI
          this.context.logger.info('[VSCodePreviewEngine] Setting up file watcher...');
          const fileWatcher = await plugin.runtime.watchFiles(data, async (changedFilePath) => {
            // Check if host still exists before reloading
            const currentHost = this.activePreviews.get(filePath);
            if (!currentHost) {
              this.context.logger.debug(
                `Preview panel no longer exists for: ${filePath}, skipping reload`
              );
              return;
            }

            try {
              this.context.logger.info(`File changed: ${changedFilePath}, reloading preview...`);
              await this.refreshPreview(documentUri);
            } catch (error) {
              // Silently handle errors if panel was disposed during reload
              this.context.logger.debug(`Failed to reload preview (may be disposed): ${error}`);
            }
          });

          // Handle panel disposal (only register once, after file watcher is set up)
          if (!this.isDisposed && this.activePreviews.has(filePath)) {
            host.getPanel().onDidDispose(() => {
              this.activePreviews.delete(filePath);
              fileWatcher.dispose();
            });
          }

          this.context.logger.success(`Preview created for: ${filePath}`);
        }
      } catch (error) {
        this.context.logger.error(`Failed to create preview for ${filePath}:`, error);
        const errorMsg = error instanceof Error ? error.message : String(error);

        // Show error in panel if it still exists
        if (!this.isDisposed && this.activePreviews.has(filePath)) {
          host.showError(errorMsg);
        }
      }
    })();

    // Return host immediately (don't wait for server)
    return host;
  }

  /**
   * Refresh an existing preview
   *
   * VS Code-specific method that:
   * 1. Uses base PreviewEngine to regenerate preview URL
   * 2. Syncs component to server
   * 3. Reloads VS Code preview panel
   */
  async refreshPreview(documentUri: vscode.Uri): Promise<void> {
    const filePath = documentUri.fsPath;
    const host = this.activePreviews.get(filePath);

    if (!host) {
      this.context.logger.warn(`No active preview found for: ${filePath}`);
      return; // Don't throw, just log warning
    }

    try {
      // Use base PreviewEngine to regenerate preview URL
      const result = await super.preview(filePath);
      const { plugin, previewUrl } = result;

      // Determine mode and render updated content
      const mode = this.getDefaultMode();
      const modeImpl = PreviewModeFactory.getMode(mode);

      const html = modeImpl.applyChrome(previewUrl, {
        theme: this.getCurrentTheme(),
        componentName: this.getComponentName(filePath),
        pluginId: plugin.metadata.id,
        filePath,
        extensionResourceUri: this.extensionContext.extensionUri,
        previewUrl,
        enableModeToggle: false,
      });

      host.showContent(plugin.metadata.id, html);
    } catch (error) {
      this.context.logger.error(`Failed to refresh preview for ${filePath}:`, error);
      // Remove host from active previews if it's disposed
      if (host && (error as any)?.message?.includes('disposed')) {
        this.activePreviews.delete(filePath);
      }
      throw error;
    }
  }

  /**
   * Close a preview
   */
  closePreview(documentUri: vscode.Uri): void {
    const filePath = documentUri.fsPath;
    const host = this.activePreviews.get(filePath);

    if (host) {
      host.dispose();
      this.activePreviews.delete(filePath);
    }
  }

  /**
   * Close all active preview panels (follows visualizer pattern)
   * Closes the singleton side panel (Pro Code mode)
   * Note: Custom editor panels (Easy Mode) are managed by VS Code and don't need explicit disposal
   */
  closeAllPreviews(): void {
    const host = WebviewHost.currentPanel;
    if (host) {
      host.dispose();
      // The singleton WebviewHost will clear itself, but we should also clear our map
      // to prevent stale references
      this.activePreviews.clear();
    }
  }

  /**
   * Get default preview mode from VS Code configuration
   * VS Code-specific method
   */
  private getDefaultMode(): PreviewMode {
    const config = vscode.workspace.getConfiguration('salesforce-previewer');
    const mode = config.get<string>('mode', 'proCode');
    return mode === 'easyMode' ? PreviewMode.EASY_MODE : PreviewMode.PRO_CODE;
  }

  /**
   * Get all active previews
   */
  getActivePreviews(): WebviewHost[] {
    return Array.from(this.activePreviews.values());
  }

  /**
   * Get preview for a file path
   */
  getPreview(filePath: string): WebviewHost | undefined {
    return this.activePreviews.get(filePath);
  }

  /**
   * Stop runtime server
   * Delegates to base PreviewEngine
   */
  async stopServer(runtimeId: string): Promise<void> {
    return super.stopServer(runtimeId);
  }

  /**
   * Get server status
   * Delegates to base PreviewEngine
   */
  getServerStatus(runtimeId: string) {
    return super.getServerStatus(runtimeId);
  }

  /**
   * Get all runtime servers
   * Delegates to base PreviewEngine
   */
  getAllRuntimeServers() {
    return super.getAllRuntimeServers();
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    if (this.isDisposed) {
      return;
    }
    this.isDisposed = true;

    // VS Code-specific: Close all preview panels
    for (const host of this.activePreviews.values()) {
      host.dispose();
    }
    this.activePreviews.clear();

    // Delegate to base class for server cleanup
    super.dispose();

    this.context.logger.info('VSCodePreviewEngine disposed');
  }

  /**
   * Get current theme (helper for chrome options)
   */
  private getCurrentTheme(): 'light' | 'dark' {
    return vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.Dark ? 'dark' : 'light';
  }

  /**
   * Get component name from file path (helper for chrome options)
   */
  private getComponentName(filePath: string): string {
    const fileName = filePath.split('/').pop() || filePath;
    return fileName.replace(/\.[^/.]+$/, ''); // Remove extension
  }
}
