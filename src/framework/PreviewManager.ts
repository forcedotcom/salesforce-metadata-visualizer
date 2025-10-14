import * as vscode from 'vscode';
import * as path from 'path';
import { VisualizationContext } from '../sdk/types/VisualizationContext';
import { IMetadataService } from '../sdk/services/IMetadataService';
import { PluginManager } from './PluginManager';
import { MetadataVisualizerPanel } from '../webview/MetadataVisualizerPanel';
import { Logger } from '../sdk/utils/logger';
import { VSCodeHelpers } from '../sdk/utils/vscodeHelpers';

/**
 * Manages preview generation using registered plugins
 * Orchestrates the visualization process
 */
export class PreviewManager {
  private pluginManager: PluginManager;
  private context: vscode.ExtensionContext;
  private metadataService: IMetadataService;
  private logger: Logger;

  constructor(
    context: vscode.ExtensionContext, 
    pluginManager: PluginManager,
    metadataService: IMetadataService
  ) {
    this.context = context;
    this.pluginManager = pluginManager;
    this.metadataService = metadataService;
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
      const panel = MetadataVisualizerPanel.currentPanel;
      if (panel) {
        panel.showUnsupported();
      }
      return;
    }

    this.logger.info(`Using plugin: ${plugin.metadata.name} (${plugin.metadata.id})`);

    // Create or show panel
    const panel = MetadataVisualizerPanel.createOrShow(extensionUri);
    panel.showLoading();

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
        panel: panel.getPanel(),
        extensionContext: this.context,
        theme: VSCodeHelpers.getCurrentTheme(),
        config: VSCodeHelpers.getConfiguration('salesforceMetadataVisualizer'),
        metadataService: this.metadataService
      };

      // Generate visualization
      this.logger.debug('Generating visualization...');
      const html = await plugin.renderer.render(data, vizContext);

      // Show in panel
      this.logger.debug('Showing visualization in panel...');
      panel.showVisualization(plugin.metadata.id, html);

      // Setup message handler for webview messages
      panel.onDidReceiveMessage(async (message) => {
        this.logger.debug('Received message from webview:', message.command);
        try {
          if (plugin.handleMessage) {
            const response = await plugin.handleMessage(message);
            if (response) {
              panel.postMessage({
                command: 'response',
                requestId: message.payload?.requestId,
                data: response
              });
            }
          }
        } catch (error) {
          this.logger.error('Error handling message:', error);
          panel.postMessage({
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
      panel.showUnsupported();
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
    const panel = MetadataVisualizerPanel.currentPanel;
    if (panel) {
      panel.dispose();
    }
  }
}

