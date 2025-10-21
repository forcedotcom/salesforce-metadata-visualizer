/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import * as vscode from 'vscode';
import { PluginManager, VisualizationEngine } from 'salesforce-metadata-visualizer';
import { PreviewManager } from '../core/PreviewManager';

/**
 * Register all VS Code commands
 *
 * Follows the design pattern from TWO_REPO_DESIGN.md
 */
export function registerCommands(
  context: vscode.ExtensionContext,
  engine: VisualizationEngine,
  pluginManager: PluginManager,
  previewManager: PreviewManager
): void {
  // Show visualizer
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.showVisualizer', async () => {
      const activeEditor = vscode.window.activeTextEditor;
      if (activeEditor && previewManager.isSupportedFile(activeEditor.document.fileName)) {
        await vscode.window.showTextDocument(activeEditor.document, {
          viewColumn: vscode.ViewColumn.One,
          preserveFocus: false,
          preview: false,
        });
        await previewManager.showPreview(activeEditor.document.uri, context.extensionUri);
      } else {
        const patterns = previewManager.getSupportedFilePatterns();
        vscode.window.showInformationMessage(
          `Please open a supported Salesforce metadata file. Supported types: ${patterns.join(', ')}`
        );
      }
    })
  );

  // List plugins
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.listPlugins', () => {
      const plugins = pluginManager.getAllPlugins();

      if (plugins.length === 0) {
        vscode.window.showInformationMessage('No visualizer plugins loaded.');
        return;
      }

      const pluginInfo = plugins
        .map(
          (p) =>
            `• ${p.metadata.name} v${p.metadata.version}\n  ID: ${p.metadata.id}\n  Author: ${p.metadata.author}\n  Supports: ${p.metadata.filePatterns.join(', ')}`
        )
        .join('\n\n');

      vscode.window.showInformationMessage(`Loaded Plugins (${plugins.length}):\n\n${pluginInfo}`, {
        modal: true,
      });
    })
  );

  // Refresh preview
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.refreshPreview', async () => {
      await previewManager.refreshPreview(context.extensionUri);
    })
  );

  // Close preview
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.closePreview', () => {
      previewManager.closePreview();
    })
  );

  // Reload plugins
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.reloadPlugins', async () => {
      try {
        await pluginManager.reloadAll();
        vscode.window.showInformationMessage('✅ Plugins reloaded!');
      } catch (error) {
        vscode.window.showErrorMessage(`Failed to reload plugins: ${error}`);
      }
    })
  );

  // Reveal storage
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.revealStorage', async () => {
      const storagePath = context.storageUri?.fsPath || context.globalStorageUri.fsPath;

      if (storagePath) {
        vscode.window
          .showInformationMessage(
            `Workspace Storage: ${storagePath}`,
            'Open in Finder/Explorer',
            'Copy Path'
          )
          .then((selection) => {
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
    })
  );

  // Mode toggle commands
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.switchToEasyMode', async () => {
      const config = vscode.workspace.getConfiguration('salesforce-metadata-visualizer');
      await config.update('mode', 'easyMode', vscode.ConfigurationTarget.Workspace);
      vscode.window.showInformationMessage('Switched to Easy Mode');
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.switchToProMode', async () => {
      const config = vscode.workspace.getConfiguration('salesforce-metadata-visualizer');
      await config.update('mode', 'proCode', vscode.ConfigurationTarget.Workspace);
      vscode.window.showInformationMessage('Switched to Pro Code Mode');
    })
  );

  // Deprecated commands
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.enableEditors', async () => {
      const config = vscode.workspace.getConfiguration('salesforce-metadata-visualizer');
      await config.update('enableCustomEditors', true, vscode.ConfigurationTarget.Workspace);
      vscode.window.showInformationMessage('Salesforce custom editors enabled.');
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.disableEditors', async () => {
      const config = vscode.workspace.getConfiguration('salesforce-metadata-visualizer');
      await config.update('enableCustomEditors', false, vscode.ConfigurationTarget.Workspace);
      vscode.window.showInformationMessage('Salesforce custom editors disabled.');
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.openAsText', async () => {
      const activeTab = vscode.window.tabGroups.activeTabGroup.activeTab;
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
        await vscode.commands.executeCommand('vscode.openWith', targetUri, 'default');
      } catch {
        const document = await vscode.workspace.openTextDocument(targetUri);
        await vscode.window.showTextDocument(document, {
          preview: true,
          viewColumn: vscode.ViewColumn.Active,
        });
      }
    })
  );
}
