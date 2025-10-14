import * as vscode from 'vscode';
import { PluginManager } from './framework/PluginManager';
import { PreviewManager } from './framework/PreviewManager';
import { IMetadataService } from './sdk/services/IMetadataService';
import { initializeVisualizer } from './framework/VisualizerInitializer';
import { Logger } from './sdk/utils/logger';

let pluginManager: PluginManager;
let previewManager: PreviewManager;
let metadataService: IMetadataService;
let logger: Logger;

export async function activate(context: vscode.ExtensionContext) {
  logger = new Logger('Extension');
  logger.info('========================================');
  logger.info('🚀 Salesforce Metadata Visualizer extension is now active');
  logger.info(`📅 Activation time: ${new Date().toISOString()}`);
  logger.info('========================================');

  // Initialize framework (handles plugin discovery, loading, and manager creation)
  const visualizerContext = await initializeVisualizer(context);
  pluginManager = visualizerContext.pluginManager;
  previewManager = visualizerContext.previewManager;
  metadataService = visualizerContext.metadataService;

  // Register commands
  registerCommands(context);

  // Register event handlers
  registerEventHandlers(context);

  logger.success(`✅ Loaded ${visualizerContext.visualizerCount} visualizer(s) from ${visualizerContext.pluginCount} plugin(s)`);
  
  // Log plugin details
  pluginManager.getAllPlugins().forEach(plugin => {
    logger.info(`  • ${plugin.metadata.name} v${plugin.metadata.version} by ${plugin.metadata.author}`);
  });
}

/**
 * Register extension commands
 */
function registerCommands(context: vscode.ExtensionContext) {
  // Command: Show visualizer
  const showVisualizerCommand = vscode.commands.registerCommand(
    'salesforce-metadata.showVisualizer',
    async () => {
      const activeEditor = vscode.window.activeTextEditor;
      if (activeEditor && previewManager.isSupportedFile(activeEditor.document.fileName)) {
        // Ensure document is in ViewColumn.One
        await vscode.window.showTextDocument(activeEditor.document, {
          viewColumn: vscode.ViewColumn.One,
          preserveFocus: false,
          preview: false
        });
        await previewManager.showPreview(activeEditor.document.uri, context.extensionUri);
      } else {
        const patterns = previewManager.getSupportedFilePatterns();
        vscode.window.showInformationMessage(
          `Please open a supported Salesforce metadata file. Supported types: ${patterns.join(', ')}`
        );
      }
    }
  );

  // Command: List plugins
  const listPluginsCommand = vscode.commands.registerCommand(
    'salesforce-metadata.listPlugins',
    () => {
      const plugins = pluginManager.getAllPlugins();
      
      if (plugins.length === 0) {
        vscode.window.showInformationMessage('No visualizer plugins loaded.');
        return;
      }
      
      const pluginInfo = plugins.map(p => 
        `• ${p.metadata.name} v${p.metadata.version}\n  ID: ${p.metadata.id}\n  Author: ${p.metadata.author}\n  Supports: ${p.metadata.filePatterns.join(', ')}`
      ).join('\n\n');
      
      vscode.window.showInformationMessage(
        `Loaded Plugins (${plugins.length}):\n\n${pluginInfo}`,
        { modal: true }
      );
    }
  );

  // Command: Refresh preview
  const refreshPreviewCommand = vscode.commands.registerCommand(
    'salesforce-metadata.refreshPreview',
    async () => {
      await previewManager.refreshPreview(context.extensionUri);
    }
  );

  // Command: Close preview
  const closePreviewCommand = vscode.commands.registerCommand(
    'salesforce-metadata.closePreview',
    () => {
      previewManager.closePreview();
    }
  );

  // Command: Reload plugins
  const reloadPluginsCommand = vscode.commands.registerCommand(
    'salesforce-metadata.reloadPlugins',
    async () => {
      try {
        logger.info('Reloading plugins...');
        // Dispose existing plugin manager
        pluginManager.dispose();
        // Re-initialize framework
        const visualizerContext = await initializeVisualizer(context);
        pluginManager = visualizerContext.pluginManager;
        previewManager = visualizerContext.previewManager;
        logger.success('Plugins reloaded successfully');
      } catch (error) {
        logger.error('Failed to reload plugins:', error);
        vscode.window.showErrorMessage(`Failed to reload plugins: ${error}`);
      }
    }
  );

  // Command: Reveal workspace storage (for debugging)
  const revealStorageCommand = vscode.commands.registerCommand(
    'salesforce-metadata.revealStorage',
    async () => {
      const storagePath = context.storageUri?.fsPath || context.globalStorageUri.fsPath;
      
      if (storagePath) {
        vscode.window.showInformationMessage(
          `Workspace Storage: ${storagePath}`,
          'Open in Finder/Explorer',
          'Copy Path'
        ).then(selection => {
          if (selection === 'Open in Finder/Explorer') {
            vscode.env.openExternal(vscode.Uri.file(storagePath));
          } else if (selection === 'Copy Path') {
            vscode.env.clipboard.writeText(storagePath);
            vscode.window.showInformationMessage('Path copied to clipboard');
          }
        });
      } else {
        vscode.window.showErrorMessage('Workspace storage not available');
      }
    }
  );

  // Command: Show metadata service info (for debugging)
  const showMetadataServiceInfoCommand = vscode.commands.registerCommand(
    'salesforce-metadata.showMetadataServiceInfo',
    async () => {
      const backend = metadataService.getBackendType();
      const available = await metadataService.isAvailable();
      
      let details = `Backend: ${backend}\nAvailable: ${available}`;
      
      if (available) {
        try {
          const orgInfo = await metadataService.getOrgInfo();
          details += `\n\nOrg Info:\nUsername: ${orgInfo.username}\nOrg ID: ${orgInfo.orgId}\nInstance: ${orgInfo.instanceUrl}`;
        } catch {
          details += '\n\n(Org info not available from this backend)';
        }
      }
      
      vscode.window.showInformationMessage(details, { modal: true });
    }
  );

  // Command: Refresh metadata cache
  const refreshMetadataCacheCommand = vscode.commands.registerCommand(
    'salesforce-metadata.refreshMetadataCache',
    async () => {
      const backend = metadataService.getBackendType();
      
      // Check if we have org access
      if (backend === 'noop' || backend === 'cache') {
        vscode.window.showWarningMessage(
          'Cannot refresh cache: No Salesforce org connection available. ' +
          'Install Salesforce Extension Pack and authenticate to an org.'
        );
        return;
      }

      // Guide user to run the SFDX command manually
      const choice = await vscode.window.showInformationMessage(
        'To refresh the metadata cache, please run:\n"SFDX: Refresh SObject Definitions"\n\nThis ensures consistency with your Salesforce development workflow.',
        'Open Command Palette',
        'Cancel'
      );

      if (choice === 'Open Command Palette') {
        await vscode.commands.executeCommand('workbench.action.showCommands');
      }
    }
  );

  context.subscriptions.push(
    showVisualizerCommand,
    listPluginsCommand,
    refreshPreviewCommand,
    closePreviewCommand,
    reloadPluginsCommand,
    revealStorageCommand,
    showMetadataServiceInfoCommand,
    refreshMetadataCacheCommand
  );
}

/**
 * Register event handlers
 */
function registerEventHandlers(context: vscode.ExtensionContext) {
  // Auto-show preview when switching to supported files
  const onDidChangeActiveTextEditor = vscode.window.onDidChangeActiveTextEditor(
    async (editor: vscode.TextEditor | undefined) => {
      if (!editor) {
        return;
      }

      const filePath = editor.document.fileName;
      logger.debug(`Active editor changed: ${filePath}`);

      const isSupported = previewManager.isSupportedFile(filePath);
      
      if (isSupported) {
        logger.debug('File is supported, showing preview');
        
        // Ensure the document is in ViewColumn.One
        if (editor.viewColumn !== vscode.ViewColumn.One) {
          await vscode.window.showTextDocument(editor.document, {
            viewColumn: vscode.ViewColumn.One,
            preserveFocus: false,
            preview: false
          });
        }
        
        await previewManager.showPreview(editor.document.uri, context.extensionUri);
      } else {
        logger.debug('File is not supported');
      }
    }
  );

  // Refresh preview when files are saved
  const onDidSaveTextDocument = vscode.workspace.onDidSaveTextDocument(
    async (document: vscode.TextDocument) => {
      if (previewManager.isSupportedFile(document.fileName)) {
        logger.debug(`File saved: ${document.fileName}, refreshing preview`);
        await previewManager.showPreview(document.uri, context.extensionUri);
      }
    }
  );

  context.subscriptions.push(
    onDidChangeActiveTextEditor,
    onDidSaveTextDocument
  );
}

export function deactivate() {
  logger.info('Salesforce Metadata Visualizer extension is now deactivated');
  
  // Cleanup resources
  if (pluginManager) {
    pluginManager.dispose();
  }
}
