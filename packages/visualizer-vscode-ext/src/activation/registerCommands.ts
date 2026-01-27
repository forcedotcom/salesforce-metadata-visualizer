/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as path from 'path';
import * as vscode from 'vscode';
import { IVisualizationPlugin } from '@salesforce/metadata-core-sdk';
import { VSCodeVisualizationEngine } from '../visualization/VSCodeVisualizationEngine';
import { VisualizationInfo } from '../types/VisualizationInfo';

/**
 * Register all VS Code commands
 *
 * Uses VSCodeVisualizationEngine which handles both parsing and rendering
 */
export function registerCommands(
  context: vscode.ExtensionContext,
  engine: VSCodeVisualizationEngine
): void {
  // Visualize command - mode-agnostic, opens in rightmost column
  // Accepts either a vscode.Uri (from context menus) or a string path (from external extensions)
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'sf.metadata.viz.showVisualizer',
      (uriOrPath?: vscode.Uri | string) => {
        // Convert string path to vscode.Uri if needed
        let uri: vscode.Uri | undefined;
        if (typeof uriOrPath === 'string') {
          // Handle both absolute and relative paths
          uri = resolvePathToUri(uriOrPath);
        } else {
          uri = uriOrPath;
        }
        return visualizeHandler(uri, context, engine);
      }
    )
  );

  // Maximize visualizer
  // This command will invoke the native maximize group command which will expand the current active tab group to full width
  // Additionally will preserve the opened tabs in other columns upon minimizing. Minimize icon is show upon executing maximize toggle.
  context.subscriptions.push(
    vscode.commands.registerCommand('sf.metadata.viz.visualizeFullScreen', () => {
      // This command is the key: it uses the built-in command.
      vscode.commands.executeCommand('workbench.action.toggleMaximizeEditorGroup');
    })
  );

  // List plugins
  context.subscriptions.push(
    vscode.commands.registerCommand('sf.metadata.viz.listPlugins', () => {
      const plugins = engine['pluginManager'].getAllVisualizerPlugins();

      if (plugins.length === 0) {
        vscode.window.showInformationMessage('No visualizer plugins loaded.');
        return;
      }

      const pluginInfo = plugins
        .map((p: IVisualizationPlugin) => {
          const metadata = (p as any).metadata;
          return `• ${metadata?.name || 'unknown'}\n  ID: ${metadata?.id || 'unknown'}\n  Author: ${metadata?.author || 'unknown'}\n  Supports: ${metadata?.filePatterns?.join(', ') || 'none'}`;
        })
        .join('\n\n');

      vscode.window.showInformationMessage(`Loaded Plugins (${plugins.length}):\n\n${pluginInfo}`, {
        modal: true,
      });
    })
  );

  // *** A4D Integration Commands Start ***
  // These commands expose visualization capabilities for cross-extension communication
  // with Agentforce Vibes (cline-fork). They are hidden from the command palette.

  // Check if a file can be visualized
  context.subscriptions.push(
    vscode.commands.registerCommand('sf.metadata.viz.canVisualize', (filePath: string): boolean => {
      if (!filePath) {
        return false;
      }
      return engine.canVisualize(filePath);
    })
  );

  // Get supported file patterns
  context.subscriptions.push(
    vscode.commands.registerCommand('sf.metadata.viz.getSupportedPatterns', (): string[] => {
      return engine.getSupportedFilePatterns();
    })
  );

  // Get visualization info for a file (combined query for efficiency)
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'sf.metadata.viz.getVisualizationInfo',
      (filePath: string): VisualizationInfo | null => {
        if (!filePath || !engine.canVisualize(filePath)) {
          return null;
        }
        const plugin = engine['pluginManager'].findVisualizerPluginForFile(filePath);
        if (!plugin) {
          return null;
        }
        const metadata = (plugin as any).metadata;
        return {
          available: true,
          pluginId: metadata?.id,
          pluginName: metadata?.name,
          autoLoadEnabled: engine.getConfig().get<boolean>('autoLoadVisualization', false),
        };
      }
    )
  );

  // Set the autoLoadVisualization setting
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'sf.metadata.viz.setAutoLoadSetting',
      async (enabled: boolean): Promise<void> => {
        const config = vscode.workspace.getConfiguration('salesforce.metadataVisualizer');
        await config.update('autoLoadVisualization', enabled, vscode.ConfigurationTarget.Global);
      }
    )
  );
  // *** A4D Integration Commands End ***
}

/**
 * Resolves a file path (absolute or relative) to a vscode.Uri.
 * Relative paths are resolved against the first workspace folder.
 *
 * @param filePath - The file path to resolve (can be absolute or relative)
 * @returns A vscode.Uri, or undefined if the path cannot be resolved
 */
function resolvePathToUri(filePath: string): vscode.Uri | undefined {
  if (!filePath) {
    return undefined;
  }

  // Check if it's already an absolute path
  if (path.isAbsolute(filePath)) {
    return vscode.Uri.file(filePath);
  }

  // Resolve relative path against workspace folder
  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (!workspaceFolders || workspaceFolders.length === 0) {
    console.warn(
      '[registerCommands] No workspace folder found to resolve relative path:',
      filePath
    );
    return undefined;
  }

  const absolutePath = path.join(workspaceFolders[0].uri.fsPath, filePath);
  return vscode.Uri.file(absolutePath);
}

/**
 * Handles the visualization logic
 */
const visualizeHandler = async (
  uri: vscode.Uri | undefined,
  context: vscode.ExtensionContext,
  engine: VSCodeVisualizationEngine
): Promise<void> => {
  // 1. Determine the target file
  // If triggered from Explorer, 'uri' is provided.
  // If triggered from Command Palette/Shortcut, use active editor.
  let targetUri = uri;
  if (!targetUri && vscode.window.activeTextEditor) {
    targetUri = vscode.window.activeTextEditor.document.uri;
  }

  if (!targetUri) {
    vscode.window.showInformationMessage('Please select a file to visualize.');
    return;
  }

  // If triggered from explorer/context, ensure the file is open in the editor (Col 1)
  // This ensures we get the split view (Text Left | Visualizer Right)
  // BUT: Only force this if the file is not already visible.
  // If it is visible (e.g. user right-clicked in a split pane), respect their current layout.
  if (uri) {
    const isVisible = vscode.window.visibleTextEditors.some(
      (editor) => editor.document.uri.fsPath === uri.fsPath
    );

    if (!isVisible) {
      await vscode.window.showTextDocument(uri, { viewColumn: vscode.ViewColumn.One });
    }
  }

  // 3. Visualize and render the active file in the rightmost column
  await engine.visualizeAndRender(targetUri, context.extensionUri);
};
