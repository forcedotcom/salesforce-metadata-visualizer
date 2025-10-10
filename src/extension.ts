import * as vscode from 'vscode';
import { PluginManager } from './framework/PluginManager';
import { PreviewManager } from './framework/PreviewManager';
import { Logger } from './sdk/utils/logger';

let pluginManager: PluginManager;
let previewManager: PreviewManager;
let logger: Logger;

export async function activate(context: vscode.ExtensionContext) {
  logger = new Logger('Extension');
  logger.info('========================================');
  logger.info('🚀 Salesforce Metadata Visualizer extension is now active');
  logger.info(`📅 Activation time: ${new Date().toISOString()}`);
  logger.info('========================================');

  // Initialize plugin manager
  pluginManager = new PluginManager(context);

  // Load plugins from metadata-viz library
  await loadPlugins(context);

  // Initialize preview manager
  previewManager = new PreviewManager(context, pluginManager);

  // Register commands
  registerCommands(context);

  // Register event handlers
  registerEventHandlers(context);

  const pluginCount = pluginManager.getAllPlugins().length;
  logger.success(`✅ Loaded ${pluginCount} visualizer plugin(s)`);
  
  // Log plugin details
  pluginManager.getAllPlugins().forEach(plugin => {
    logger.info(`  • ${plugin.metadata.name} v${plugin.metadata.version} by ${plugin.metadata.author}`);
  });
}

/**
 * Load all visualizer plugins from sf-metadata-viz-plugin library
 */
async function loadPlugins(context: vscode.ExtensionContext) {
  logger.info('Loading visualizers from sf-metadata-viz-plugin...');
  
  try {
    // Import the library
    const { getAllVisualizers } = await import('sf-metadata-viz-plugin');
    const visualizers = getAllVisualizers();
    
    logger.info(`Found ${visualizers.length} visualizer(s) in library`);
    
    // Register all visualizers
    for (const visualizer of visualizers) {
      await pluginManager.register(visualizer);
      logger.success(`✅ Registered: ${visualizer.metadata.name} v${visualizer.metadata.version}`);
    }
    
    logger.success(`🎉 Successfully loaded ${visualizers.length} visualizer(s)`);
  } catch (error) {
    logger.error('Failed to load visualizers from library:', error);
    logger.warn('⚠️  Library sf-metadata-viz-plugin not found or failed to load.');
    logger.info('Setup instructions:');
    logger.info('  1. cd ../sf-metadata-viz-plugin');
    logger.info('  2. npm install && npm run build');
    logger.info('  3. npm link');
    logger.info('  4. cd ../salesforce-metadata-visualizer');
    logger.info('  5. npm link sf-metadata-viz-plugin');
    
    vscode.window.showWarningMessage(
      'Metadata visualizers library not found. Check Output panel for setup instructions.'
    );
  }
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
        await pluginManager.reloadAll();
        vscode.window.showInformationMessage('✅ Plugins reloaded successfully');
      } catch (error) {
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

  context.subscriptions.push(
    showVisualizerCommand,
    listPluginsCommand,
    refreshPreviewCommand,
    closePreviewCommand,
    reloadPluginsCommand,
    revealStorageCommand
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
