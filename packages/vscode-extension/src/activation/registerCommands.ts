/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import * as vscode from 'vscode';
import { IMetadataVisualizer } from 'salesforce-metadata-visualizer';
import { VSCodeVisualizationEngine } from '../visualization/VSCodeVisualizationEngine';

/**
 * Register all VS Code commands
 *
 * Uses VSCodeVisualizationEngine which handles both parsing and rendering
 */
export function registerCommands(
  context: vscode.ExtensionContext,
  engine: VSCodeVisualizationEngine
): void {
  // Show visualizer
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.showVisualizer', async () => {
      const activeEditor = vscode.window.activeTextEditor;
      if (activeEditor && engine.canVisualize(activeEditor.document.fileName)) {
        await vscode.window.showTextDocument(activeEditor.document, {
          viewColumn: vscode.ViewColumn.One,
          preserveFocus: false,
          preview: false,
        });
        await engine.visualizeAndRender(activeEditor.document.uri, context.extensionUri);
      } else {
        const patterns = engine.getSupportedFilePatterns();
        vscode.window.showInformationMessage(
          `Please open a supported Salesforce metadata file. Supported types: ${patterns.join(', ')}`
        );
      }
    })
  );

  // List plugins
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.listPlugins', () => {
      const plugins = engine['pluginManager'].getAllPlugins();

      if (plugins.length === 0) {
        vscode.window.showInformationMessage('No visualizer plugins loaded.');
        return;
      }

      const pluginInfo = plugins
        .map(
          (p: IMetadataVisualizer) =>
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
      await engine.refreshPreview(context.extensionUri);
    })
  );

  // Close preview
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.closePreview', () => {
      engine.closePreview();
    })
  );

  // Reload plugins
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.reloadPlugins', async () => {
      try {
        await engine['pluginManager'].reloadAll();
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
