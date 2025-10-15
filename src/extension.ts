import * as vscode from 'vscode';
import { PluginManager } from './framework/PluginManager';
import { PreviewManager } from './framework/PreviewManager';
import { initializeVisualizer } from './framework/VisualizerInitializer';
import { Logger } from './sdk/utils/logger';
import { GenericEditorProvider } from './editors/GenericEditorProvider';
import { EditorPluginDiscovery } from './editors/PluginDiscovery';
import { getEditorPluginRegistry } from './editors/PluginRegistry';

let pluginManager: PluginManager;
let previewManager: PreviewManager;
let logger: Logger;
let genericEditorDisposable: vscode.Disposable | undefined;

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

  // Always register the generic custom editor provider (it will fallback to text when disabled)
  if (!genericEditorDisposable) {
    const provider = new GenericEditorProvider();
    genericEditorDisposable = vscode.window.registerCustomEditorProvider(
      'salesforce.metadataEditor',
      provider,
      { webviewOptions: { retainContextWhenHidden: true }, supportsMultipleEditorsPerDocument: false }
    );
    context.subscriptions.push(genericEditorDisposable);
  }

  // Initialize custom editors (plugins) if enabled
  await initializeEditorsIfEnabled(context);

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

  // Commands: Enable/Disable editors and reset associations
  const enableEditors = vscode.commands.registerCommand(
    'salesforce-metadata.enableEditors',
    async () => {
      const config = vscode.workspace.getConfiguration(undefined, null);
      await config.update('salesforce-metadata-visualizer.enableCustomEditors', true, vscode.ConfigurationTarget.Workspace);
      await initializeEditorsIfEnabled(context);
      vscode.window.showInformationMessage('Salesforce custom editors enabled.');
    }
  );

  const disableEditors = vscode.commands.registerCommand(
    'salesforce-metadata.disableEditors',
    async () => {
      const config = vscode.workspace.getConfiguration(undefined, null);
      await config.update('salesforce-metadata-visualizer.enableCustomEditors', false, vscode.ConfigurationTarget.Workspace);
      vscode.window.showInformationMessage('Salesforce custom editors disabled.');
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
    revealStorageCommand,
    enableEditors,
    disableEditors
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
      const editor = vscode.window.visibleTextEditors.find(editor => editor.document === document);
      if (!editor) return;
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

  // Re-initialize editors on config changes
  const onDidChangeConfiguration = vscode.workspace.onDidChangeConfiguration(async (e) => {
    if (e.affectsConfiguration('salesforce-metadata-visualizer.enableCustomEditors') ||
        e.affectsConfiguration('salesforceMetadataVisualizer.editorPluginPaths')) {
      await initializeEditorsIfEnabled(context);
    }
  });
  context.subscriptions.push(onDidChangeConfiguration);
}

export function deactivate() {
  logger.info('Salesforce Metadata Visualizer extension is now deactivated');
  
  // Cleanup resources
  if (pluginManager) {
    pluginManager.dispose();
  }
}

async function initializeEditorsIfEnabled(context: vscode.ExtensionContext) {
  const config = vscode.workspace.getConfiguration(undefined, null);
  const enabled = config.get<boolean>('salesforce-metadata-visualizer.enableCustomEditors', false);
  if (!enabled) {
    return;
  }

  const registry = getEditorPluginRegistry();
  registry.clear();

  // Discover editor plugins
  const extra = config.get<string[]>('salesforceMetadataVisualizer.editorPluginPaths', []) || [];
  const discovery = new EditorPluginDiscovery();
  const plugins = await discovery.discoverAll(extra, context);
  registry.registerPlugins(plugins, context);
}
