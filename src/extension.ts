import * as vscode from 'vscode';
import { PluginManager } from './core/PluginManager';
import { PreviewManager } from './core/PreviewManager';
import { initializeVisualizer } from './core/VisualizerInitializer';
import { Logger } from './sdk/utils/logger';
import { GenericEditorProvider } from './core/GenericEditorProvider';
import { VisualizationMode } from './sdk/types/VisualizationMode';
import { getAllVisualizers } from 'salesforce-metadata-visualizer-plugins';
import { IMetadataApi, IMetadataVisualizer } from './sdk';

let pluginManager: PluginManager;
let previewManager: PreviewManager;
let logger: Logger;
let genericEditorDisposable: vscode.Disposable | undefined;

export async function activate(context: vscode.ExtensionContext): Promise<IMetadataApi> {
  logger = new Logger('Extension');
  logger.info('========================================');
  logger.info('🚀 Salesforce Metadata Visualizer extension is now active (v1.0)');
  logger.info(`📅 Activation time: ${new Date().toISOString()}`);
  logger.info('========================================');

  const visualizers = getAllVisualizers();
  logger.info(`📦 Loaded ${visualizers.length} official visualizer(s) (bundled)`);

  const visualizerContext = await initializeVisualizer(context, visualizers);
  pluginManager = visualizerContext.pluginManager;
  previewManager = visualizerContext.previewManager;
  
  if (!genericEditorDisposable) {
    const provider = new GenericEditorProvider(pluginManager);
    genericEditorDisposable = vscode.window.registerCustomEditorProvider(
      'salesforce.metadataEditor',
      provider,
      { webviewOptions: { retainContextWhenHidden: true }, supportsMultipleEditorsPerDocument: false }
    );
    context.subscriptions.push(genericEditorDisposable);
  }

  // Register commands
  registerCommands(context);

  // Register event handlers
  registerEventHandlers(context);

  logger.success(`✅ Loaded ${visualizerContext.visualizerCount} visualizer(s)`);
  
  // Log plugin details
  pluginManager.getAllPlugins().forEach(plugin => {
    logger.info(`  • ${plugin.metadata.name} v${plugin.metadata.version} by ${plugin.metadata.author}`);
  });

  // Return API for external extensions
  return {
    register: async (visualizer: IMetadataVisualizer) => {
      await pluginManager.register(visualizer);
      logger.info(`✅ External visualizer registered: ${visualizer.metadata.name}`);
    },
    unregister: (pluginId: string) => {
      pluginManager.unregister(pluginId);
      logger.info(`✅ External visualizer unregistered: ${pluginId}`);
    }
  } as IMetadataApi;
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
        const visualizers = getAllVisualizers();
        const visualizerContext = await initializeVisualizer(context, visualizers);
        pluginManager = visualizerContext.pluginManager;
        previewManager = visualizerContext.previewManager;
        logger.success('Plugins reloaded successfully');
      } catch (error) {
        logger.error('Failed to reload plugins:', error);
        vscode.window.showErrorMessage(`Failed to reload plugins: ${error}`);
      }
    }
  );

  // Commands: Switch between Easy and Pro modes
  const switchToEasyMode = vscode.commands.registerCommand(
    'salesforce-metadata.switchToEasyMode',
    async () => {
      const config = vscode.workspace.getConfiguration(undefined, null);
      await config.update('salesforce-metadata-visualizer.mode', VisualizationMode.EASY_MODE, vscode.ConfigurationTarget.Workspace);
      vscode.window.showInformationMessage('✨ Switched to Easy Mode: Full-screen custom editors enabled.');
    }
  );

  const switchToProMode = vscode.commands.registerCommand(
    'salesforce-metadata.switchToProMode',
    async () => {
      const config = vscode.workspace.getConfiguration(undefined, null);
      await config.update('salesforce-metadata-visualizer.mode', VisualizationMode.PRO_CODE, vscode.ConfigurationTarget.Workspace);
      vscode.window.showInformationMessage('⚡ Switched to Pro Code Mode: Text editor + side panel preview enabled.');
    }
  );

  // Legacy commands for backward compatibility
  const enableEditors = vscode.commands.registerCommand(
    'salesforce-metadata.enableEditors',
    async () => {
      await vscode.commands.executeCommand('salesforce-metadata.switchToEasyMode');
    }
  );

  const disableEditors = vscode.commands.registerCommand(
    'salesforce-metadata.disableEditors',
    async () => {
      await vscode.commands.executeCommand('salesforce-metadata.switchToProMode');
    }
  );

  // Command: Open current file as Text Editor (from custom editor)
  const openAsText = vscode.commands.registerCommand(
    'salesforce-metadata.openAsText',
    async () => {
      const activeTab = vscode.window.tabGroups.activeTabGroup.activeTab;
      // Prefer the active document if available; fallback to visible editors
      let targetUri: vscode.Uri | undefined;
      if (activeTab && activeTab.input && (activeTab.input as any).uri) {
        targetUri = (activeTab.input as any).uri as vscode.Uri;
      } else if (vscode.window.activeTextEditor) {
        targetUri = vscode.window.activeTextEditor.document.uri;
      }

      if (!targetUri) {
        vscode.window.showWarningMessage('No active file to open as text.');
        return;
      }

      try {
        // Reopen the file with the default text editor
        await vscode.commands.executeCommand('vscode.openWith', targetUri, 'default');
      } catch (err) {
        // Fallback: show as regular text document
        const document = await vscode.workspace.openTextDocument(targetUri);
        await vscode.window.showTextDocument(document, { preview: true, viewColumn: vscode.ViewColumn.Active });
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
    revealStorageCommand,
    switchToEasyMode,
    switchToProMode,
    enableEditors,
    disableEditors,
    openAsText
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
}

export function deactivate() {
  logger.info('Salesforce Metadata Visualizer extension is now deactivated');
  
  // Cleanup resources
  if (pluginManager) {
    pluginManager.dispose();
  }
}
