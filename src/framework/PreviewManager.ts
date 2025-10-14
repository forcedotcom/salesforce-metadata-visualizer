import * as vscode from 'vscode';
import * as path from 'path';
import { VisualizationContext } from '../sdk/types/VisualizationContext';
import { PluginManager } from './PluginManager';
import { WebviewHost } from './WebviewHost';
import { Logger } from '../sdk/utils/logger';
import { VSCodeHelpers } from '../sdk/utils/vscodeHelpers';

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
   * Show preview for a file
   */
  async showPreview(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri
  ): Promise<void> {
    const filePath = documentUri.fsPath;
    this.logger.info(`Showing preview for: ${filePath}`);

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

    // Create or show webview host
    const host = WebviewHost.createOrShow(extensionUri);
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

      // Create visualization context
      const vizContext: VisualizationContext = {
        filePath,
        fileName: path.basename(filePath),
        extensionUri,
        workspaceUri: vscode.workspace.workspaceFolders?.[0]?.uri,
        panel: host.getPanel(),
        extensionContext: this.context,
        theme: VSCodeHelpers.getCurrentTheme(),
        config: VSCodeHelpers.getConfiguration('salesforceMetadataVisualizer')
      };

      // Generate visualization
      this.logger.debug('Generating visualization...');
      const html = await plugin.renderer.render(data, vizContext);

      // Show in host
      this.logger.debug('Showing visualization in webview host...');
      host.showContent(plugin.metadata.id, html);

      // Setup message handler for webview messages
      host.onDidReceiveMessage(async (message) => {
        this.logger.debug('Received message from webview:', message.command);
        try {
          if (plugin.handleMessage) {
            const response = await plugin.handleMessage(message);
            if (response) {
              host.postMessage({
                command: 'response',
                requestId: message.payload?.requestId,
                data: response
              });
            }
          }
        } catch (error) {
          this.logger.error('Error handling message:', error);
          host.postMessage({
            command: 'error',
            requestId: message.payload?.requestId,
            error: error instanceof Error ? error.message : String(error)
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
}

