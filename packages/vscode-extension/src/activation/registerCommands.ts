/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import * as vscode from 'vscode';
import { IMetadataVisualizer } from 'salesforce-metadata-visualizer';
import { VSCodeVisualizationEngine } from '../visualization/VSCodeVisualizationEngine';
import { VisualizationMode } from '../types/VisualizationMode';
import { resetFileTracking } from './registerListeners';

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
        // Read mode from configuration
        const config = vscode.workspace.getConfiguration('salesforce-metadata-visualizer');
        const configMode = config.get<string>('mode', VisualizationMode.PRO_CODE);
        const mode = configMode === VisualizationMode.EASY_MODE 
          ? VisualizationMode.EASY_MODE 
          : VisualizationMode.PRO_CODE;
        
        await vscode.window.showTextDocument(activeEditor.document, {
          viewColumn: vscode.ViewColumn.One,
          preserveFocus: false,
          preview: false,
        });
        await engine.visualizeAndRender(activeEditor.document.uri, context.extensionUri, mode);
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
      await config.update('mode', VisualizationMode.EASY_MODE, vscode.ConfigurationTarget.Workspace);

      // Automatically reload the active file to apply the new mode
      // This will close both webview panel and text editor, then reopen
      await reloadActiveFile();

      // Show success notification
      vscode.window.showInformationMessage('✅ Switched to Easy Mode (Full-screen editors)');
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.switchToProMode', async () => {
      const config = vscode.workspace.getConfiguration('salesforce-metadata-visualizer');
      await config.update('mode', VisualizationMode.PRO_CODE, vscode.ConfigurationTarget.Workspace);

      // Automatically reload the active file to apply the new mode
      // This will close both webview panel and text editor, then reopen
      await reloadActiveFile();

      // Show success notification
      vscode.window.showInformationMessage('✅ Switched to Pro Code Mode (Text + side panel)');
    })
  );

  /**
   * Helper function to properly reload the active file
   * Handles both text editors (Pro Code) and custom editors (Easy Mode)
   * 
   * Process:
   * 1. Get URI from active editor or tab
   * 2. Close all open editors/webviews
   * 3. Reopen with mode-specific editor type and layout
   * 4. For Pro Code: Explicitly trigger side panel visualization
   */
  async function reloadActiveFile(): Promise<void> {
    // Get URI from either text editor (Pro Code) or custom editor tab (Easy Mode)
    let uri: vscode.Uri | undefined;

    const activeEditor = vscode.window.activeTextEditor;
    if (activeEditor) {
      uri = activeEditor.document.uri;
    } else {
      // Check active tab for custom editor
      const activeTab = vscode.window.tabGroups.activeTabGroup.activeTab;
      if (activeTab && activeTab.input && (activeTab.input as any).uri) {
        uri = (activeTab.input as any).uri as vscode.Uri;
      }
    }

    if (!uri) {
      return;
    }

    // Get current mode setting
    const config = vscode.workspace.getConfiguration('salesforce-metadata-visualizer');
    const mode = config.get<string>('mode', VisualizationMode.PRO_CODE);

    // Determine editor type and layout based on mode
    const viewType = mode === VisualizationMode.EASY_MODE ? 'salesforce.metadataEditor' : 'default';
    const viewColumn = mode === VisualizationMode.EASY_MODE 
      ? vscode.ViewColumn.Active    // Easy Mode: Full-screen custom editor
      : vscode.ViewColumn.One;       // Pro Code: Text editor in column 1

    // Close any existing webview panels and editors
    engine.closePreview();
    await vscode.commands.executeCommand('workbench.action.closeActiveEditor');

    // Wait for cleanup to complete
    await new Promise((resolve) => setTimeout(resolve, 150));

    // Reopen the file with mode-specific editor
    await vscode.commands.executeCommand('vscode.openWith', uri, viewType, viewColumn);

    // Pro Code mode: Explicitly trigger side panel visualization
    if (mode === VisualizationMode.PRO_CODE) {
      // Wait for text editor to fully initialize
      await new Promise((resolve) => setTimeout(resolve, 200));
      
      // Reset file tracking to ensure listener doesn't skip this file
      resetFileTracking();
      
      // Show the visualizer side panel (column 2)
      await engine.visualizeAndRender(uri, context.extensionUri, VisualizationMode.PRO_CODE);
    }
  }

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
