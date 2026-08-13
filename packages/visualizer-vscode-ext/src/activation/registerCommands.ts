/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { ITelemetry } from '@salesforce/metadata-core-sdk';
import { RegisteredPlugin } from '@salesforce/metadata-visualizer-core';
import { VSCodeVisualizationEngine } from '../visualization/VSCodeVisualizationEngine';
import { VisualizerInfo } from '../types/VisualizerInfo';
import { ShowVisualizerDataArgs, ShowVisualizerDataResult } from '../types/ShowVisualizerData';
import { inspectPayload } from '../utils/validatePayload';

/**
 * Infer the UI trigger that initiated a visualization command.
 * VS Code doesn't expose which surface invoked a command, so we infer from the arguments.
 * Editor title button is handled by a dedicated wrapper command for precise attribution.
 */
function inferVisualizationTrigger(uriOrPath: vscode.Uri | string | undefined): string {
  if (uriOrPath instanceof vscode.Uri) {
    return 'contextMenu';
  }
  if (typeof uriOrPath === 'string') {
    return 'externalExtension';
  }
  return 'commandPalette';
}

/**
 * Register all VS Code commands
 *
 * Uses VSCodeVisualizationEngine which handles both parsing and rendering
 */
export function registerCommands(
  context: vscode.ExtensionContext,
  engine: VSCodeVisualizationEngine,
  telemetry: ITelemetry
): void {
  // Visualize command - mode-agnostic, opens in rightmost column
  // Accepts either a vscode.Uri (from context menus) or a string path (from external extensions)
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'sf.metadata.viz.showVisualizer',
      (uriOrPath?: vscode.Uri | string) => {
        const trigger = inferVisualizationTrigger(uriOrPath);
        let uri: vscode.Uri | undefined;
        if (typeof uriOrPath === 'string') {
          uri = resolvePathToUri(uriOrPath, engine);
        } else {
          uri = uriOrPath;
        }

        return commandWrapper(
          'sf.metadata.viz.showVisualizer',
          telemetry,
          () => visualizeHandler(uri, context, engine),
          { entryPoint: trigger }
        );
      }
    )
  );

  // Thin wrapper for editor title button — VS Code menus don't support custom args,
  // so a dedicated command is needed to distinguish editor title from context menu clicks.
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'sf.metadata.viz.showVisualizerFromEditorTitle',
      (uri?: vscode.Uri) => {
        return commandWrapper(
          'sf.metadata.viz.showVisualizer',
          telemetry,
          () => visualizeHandler(uri, context, engine),
          { entryPoint: 'editorTitle' }
        );
      }
    )
  );

  // Maximize visualizer
  // This command will invoke the native maximize group command which will expand the current active tab group to full width
  // Additionally will preserve the opened tabs in other columns upon minimizing. Minimize icon is show upon executing maximize toggle.
  context.subscriptions.push(
    vscode.commands.registerCommand('sf.metadata.viz.visualizeFullScreen', () =>
      commandWrapper('sf.metadata.viz.visualizeFullScreen', telemetry, () => {
        // This command is the key: it uses the built-in command.
        vscode.commands.executeCommand('workbench.action.toggleMaximizeEditorGroup');
      })
    )
  );

  // List plugins
  context.subscriptions.push(
    vscode.commands.registerCommand('sf.metadata.viz.listPlugins', () =>
      commandWrapper('sf.metadata.viz.listPlugins', telemetry, () => {
        const plugins = engine.getPluginManager().getAllVisualizerPlugins();

        if (plugins.length === 0) {
          vscode.window.showInformationMessage('No visualizer plugins loaded.');
          return;
        }

        const pluginInfo = plugins
          .map((p: RegisteredPlugin) => {
            return (
              `• ${p.metadata.name}\n` +
              `  Author: ${p.metadata.author}\n` +
              `  Supports: ${p.metadata.filePatterns.join(', ')}`
            );
          })
          .join('\n\n');

        vscode.window.showInformationMessage(
          `Loaded Plugins (${plugins.length}):\n\n${pluginInfo}`,
          {
            modal: true,
          }
        );
      })
    )
  );

  // *** In-memory payload render command (programmatic-only) ***
  // Lets another extension push a typed payload to be visualized by a plugin
  // selected by id, with no file on disk. Hidden from the command palette
  // ("when": "false" in package.json contributions) — invoked only via
  // executeCommand by a host that already holds the payload + plugin id.
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'sf.metadata.viz.showVisualizerData',
      async (arg?: ShowVisualizerDataArgs): Promise<ShowVisualizerDataResult> => {
        if (
          !arg ||
          typeof arg !== 'object' ||
          typeof arg.pluginId !== 'string' ||
          arg.pluginId.trim() === '' ||
          typeof arg.callerId !== 'string' ||
          arg.callerId.trim() === '' ||
          arg.data === null ||
          arg.data === undefined
        ) {
          telemetry.sendEvent('visualization.data.rejected', {
            status: 'invalid',
            reason: 'invalid_arguments',
          });
          return { ok: false, code: 'invalid_arguments' };
        }

        const callerId = arg.callerId.trim();
        if (!vscode.extensions.getExtension(callerId)) {
          telemetry.sendEvent('visualization.data.rejected', {
            status: 'invalid',
            reason: 'caller_not_installed',
          });
          engine.getLogger().warn('Rejected in-memory visualization from an unknown caller.');
          return { ok: false, code: 'caller_not_installed' };
        }

        const pluginId = arg.pluginId.trim();
        const plugin = engine.getPluginManager().getVisualizerPluginById(pluginId);
        if (!plugin) {
          telemetry.sendEvent('visualization.data.rejected', {
            status: 'invalid',
            reason: 'plugin_not_found',
          });
          return { ok: false, code: 'plugin_not_found' };
        }
        if (!plugin.metadata.payloadOnly || typeof plugin.parser.parseContent !== 'function') {
          telemetry.sendEvent('visualization.data.rejected', {
            status: 'invalid',
            reason: 'plugin_not_payload_capable',
            pluginId,
          });
          return { ok: false, code: 'plugin_not_payload_capable' };
        }

        const inspection = inspectPayload(arg.data);
        if (!inspection.valid) {
          const code = inspection.reason === 'too_large' ? 'payload_too_large' : 'unsafe_payload';
          telemetry.sendEvent('visualization.data.rejected', {
            status: 'invalid',
            reason: inspection.reason,
            pluginId,
          });
          engine
            .getLogger()
            .warn(`Rejected in-memory visualization payload: ${inspection.reason}.`);
          return { ok: false, code };
        }
        if (inspection.exceedsSoftLimit) {
          telemetry.sendEvent(
            'visualization.data.largePayload',
            { pluginId, sizeBand: 'over_256k' },
            { payloadBytes: inspection.byteSize }
          );
        }

        return commandWrapper(
          'sf.metadata.viz.showVisualizerData',
          telemetry,
          () =>
            engine.visualizeDataAndRender(arg.data, context.extensionUri, {
              pluginId,
              callerId,
            }),
          { entryPoint: 'externalExtension', pluginId }
        );
      }
    )
  );

  // *** A4D Integration Command ***
  // These commands expose visualization capabilities for cross-extension communication
  // with Agentforce Vibes (cline-fork). They are hidden from the command palette.

  // Get visualizer info for a file (null = not visualizable)
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'sf.metadata.viz.getVisualizerInfo',
      (filePath: string): VisualizerInfo | null => {
        if (!filePath || !engine.canVisualize(filePath)) {
          return null;
        }
        const plugin = engine.getPluginManager().findVisualizerPluginForFile(filePath);
        if (!plugin) {
          return null;
        }
        return {
          pluginId: plugin.metadata.id,
          pluginName: plugin.metadata.name,
        };
      }
    )
  );
}

/**
 * Resolves a file path (absolute or relative) to a vscode.Uri.
 * Relative paths are resolved against the first workspace folder.
 * Uses the standard URL API for resolution (no custom path logic).
 */
function resolvePathToUri(
  filePath: string,
  engine: VSCodeVisualizationEngine
): vscode.Uri | undefined {
  if (!filePath) {
    return undefined;
  }

  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (!workspaceFolders || workspaceFolders.length === 0) {
    engine.getLogger().warn('No workspace folder found to resolve relative path:', filePath);
    return undefined;
  }

  const base = workspaceFolders[0].uri.toString();
  const baseWithSlash = base.endsWith('/') ? base : `${base}/`;
  const normalizedPath = filePath.replace(/\\/g, '/');
  const resolved = new URL(normalizedPath, baseWithSlash);
  return vscode.Uri.parse(resolved.toString());
}

async function commandWrapper<T>(
  commandId: string,
  telemetry: ITelemetry,
  fn: () => Promise<T> | T,
  properties: Record<string, string> = {}
): Promise<T> {
  const start = Date.now();
  try {
    const result = await fn();
    const status =
      typeof result === 'object' && result !== null && 'ok' in result && result.ok === false
        ? 'failure'
        : 'success';
    telemetry.sendEvent(
      'command.executed',
      { commandId, status, ...properties },
      { executionTimeMs: Date.now() - start }
    );
    return result;
  } catch (error) {
    telemetry.sendEvent(
      'command.error',
      { commandId, status: 'error', ...properties },
      { executionTimeMs: Date.now() - start }
    );
    telemetry.sendException('command.error', error, {
      commandId,
      ...properties,
    });
    throw error;
  }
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
