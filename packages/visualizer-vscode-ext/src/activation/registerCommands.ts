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
import { ShowVisualizerDataResult } from '../types/ShowVisualizerData';
import { validateAndSnapshotPayload } from '../utils/validatePayload';
import { PayloadTelemetryEvent } from '../telemetry/payloadTelemetry';

const normalizeIdentifier = (value: unknown): string | undefined => {
  if (typeof value !== 'string') {
    return undefined;
  }
  const normalized = value.trim();
  return normalized.length >= 1 && normalized.length <= 128 ? normalized : undefined;
};

type PayloadCommandEnvelopeResult =
  | { ok: true; callerId: unknown; pluginId: unknown; data: unknown }
  | { ok: false; unsafe: boolean };

/** Read the cross-extension command envelope without invoking accessors. */
const readPayloadCommandEnvelope = (value: unknown): PayloadCommandEnvelopeResult => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, unsafe: false };
  }
  try {
    const prototype = Reflect.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      return { ok: false, unsafe: true };
    }
    let unsafeDescriptor = false;
    const readDataProperty = (
      key: 'callerId' | 'pluginId' | 'data'
    ): PropertyDescriptor | undefined => {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor) {
        return undefined;
      }
      if (!descriptor.enumerable || !('value' in descriptor)) {
        unsafeDescriptor = true;
        return undefined;
      }
      return descriptor;
    };
    const callerId = readDataProperty('callerId');
    const pluginId = readDataProperty('pluginId');
    const data = readDataProperty('data');
    if (unsafeDescriptor) {
      return { ok: false, unsafe: true };
    }
    if (!callerId || !pluginId || !data) {
      return { ok: false, unsafe: false };
    }
    return {
      ok: true,
      callerId: callerId.value as unknown,
      pluginId: pluginId.value as unknown,
      data: data.value as unknown,
    };
  } catch {
    return { ok: false, unsafe: true };
  }
};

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
  const largePayloadState = new Map<string, Map<string, boolean>>();
  const clearLargePayloadPlugin = (pluginId: string): void => {
    for (const [claimedCallerId, plugins] of largePayloadState) {
      plugins.delete(pluginId);
      if (plugins.size === 0) {
        largePayloadState.delete(claimedCallerId);
      }
    }
  };
  const unsubscribeRegistry = engine.getPluginManager().onDidChangePluginRegistry((event) => {
    if (event.type === 'unregistered') {
      clearLargePayloadPlugin(event.pluginId);
    }
  });
  context.subscriptions.push({
    dispose: () => {
      unsubscribeRegistry();
      largePayloadState.clear();
    },
  });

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
      async (arg?: unknown): Promise<ShowVisualizerDataResult> => {
        const envelope = readPayloadCommandEnvelope(arg);
        if (!envelope.ok) {
          telemetry.sendEvent(PayloadTelemetryEvent.REJECTED, {
            status: 'invalid',
            reason: envelope.unsafe ? 'unsafe_shape' : 'invalid_arguments',
          });
          return {
            ok: false,
            code: envelope.unsafe ? 'unsafe_payload' : 'invalid_arguments',
          };
        }
        // VS Code exposes only the caller-provided extension id. Treat it as an
        // installed-extension claim, never as authenticated caller identity.
        const claimedCallerId = normalizeIdentifier(envelope.callerId);
        const pluginId = normalizeIdentifier(envelope.pluginId);
        if (
          !pluginId ||
          !claimedCallerId ||
          envelope.data === null ||
          envelope.data === undefined
        ) {
          telemetry.sendEvent(PayloadTelemetryEvent.REJECTED, {
            status: 'invalid',
            reason: 'invalid_arguments',
          });
          return { ok: false, code: 'invalid_arguments' };
        }

        // VS Code does not expose the invoking extension. This verifies that the
        // claimed caller is installed (useful integration validation), but is not
        // authentication and must not be used as an authorization boundary.
        if (!vscode.extensions.getExtension(claimedCallerId)) {
          telemetry.sendEvent(PayloadTelemetryEvent.REJECTED, {
            status: 'invalid',
            reason: 'caller_not_installed',
            claimedCallerId,
            pluginId,
          });
          engine.getLogger().warn('Rejected in-memory visualization from an unknown caller.');
          return { ok: false, code: 'caller_not_installed' };
        }

        const status = engine.getPluginManager().getPluginStatus(pluginId);
        if (!status) {
          telemetry.sendEvent(PayloadTelemetryEvent.REJECTED, {
            status: 'invalid',
            reason: 'plugin_not_found',
            claimedCallerId,
            pluginId,
          });
          return { ok: false, code: 'plugin_not_found' };
        }
        if (status.availability === 'disabled') {
          telemetry.sendEvent(PayloadTelemetryEvent.REJECTED, {
            status: 'invalid',
            reason: 'plugin_disabled',
            claimedCallerId,
            pluginId,
          });
          return { ok: false, code: 'plugin_disabled' };
        }
        if (status.availability === 'unavailable' || !status.plugin) {
          telemetry.sendEvent(PayloadTelemetryEvent.REJECTED, {
            status: 'invalid',
            reason: 'plugin_unavailable',
            claimedCallerId,
            pluginId,
          });
          return { ok: false, code: 'plugin_unavailable' };
        }
        if (!status.payloadCapable) {
          telemetry.sendEvent(PayloadTelemetryEvent.REJECTED, {
            status: 'invalid',
            reason: 'plugin_not_payload_capable',
            claimedCallerId,
            pluginId,
          });
          return { ok: false, code: 'plugin_not_payload_capable' };
        }

        const inspection = validateAndSnapshotPayload(envelope.data);
        if (!inspection.valid) {
          const code = inspection.reason === 'too_large' ? 'payload_too_large' : 'unsafe_payload';
          telemetry.sendEvent(PayloadTelemetryEvent.REJECTED, {
            status: 'invalid',
            reason: inspection.reason,
            claimedCallerId,
            pluginId,
          });
          engine
            .getLogger()
            .warn(`Rejected in-memory visualization payload: ${inspection.reason}.`);
          return { ok: false, code };
        }

        const callerState = largePayloadState.get(claimedCallerId) ?? new Map<string, boolean>();
        const wasLarge = callerState.get(pluginId) ?? false;
        callerState.set(pluginId, inspection.exceedsSoftLimit);
        largePayloadState.set(claimedCallerId, callerState);
        if (inspection.exceedsSoftLimit && !wasLarge) {
          telemetry.sendEvent(
            PayloadTelemetryEvent.LARGE_PAYLOAD,
            { claimedCallerId, pluginId, sizeBand: 'over_256k' },
            { payloadBytes: inspection.byteSize }
          );
        }

        return commandWrapper(
          'sf.metadata.viz.showVisualizerData',
          telemetry,
          () =>
            engine.visualizeDataAndRender(inspection.snapshot, context.extensionUri, {
              pluginId,
              claimedCallerId,
            }),
          { entryPoint: 'externalExtension', pluginId, claimedCallerId }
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
    const reportedError =
      commandId === 'sf.metadata.viz.showVisualizerData'
        ? new Error('Payload visualization failed.')
        : error;
    telemetry.sendException('command.error', reportedError, {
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
