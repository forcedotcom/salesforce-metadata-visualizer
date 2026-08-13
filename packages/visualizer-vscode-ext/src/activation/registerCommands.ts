/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import {
  ITelemetry,
  PluginError,
  ErrorBuilder,
  ErrorCategory,
} from '@salesforce/metadata-core-sdk';
import { RegisteredPlugin } from '@salesforce/metadata-visualizer-core';
import { VSCodeVisualizationEngine } from '../visualization/VSCodeVisualizationEngine';
import { VisualizerInfo } from '../types/VisualizerInfo';
import { VSCodeHelpers } from '../utils/vscodeHelpers';

/** [5265139831-k] Soft-warn threshold (bytes, via JSON.stringify(data).length) for showVisualizerData's payload. */
const PAYLOAD_SOFT_CAP_BYTES = 5 * 1024 * 1024;
/** [5265139831-k] Hard-reject threshold (bytes) for showVisualizerData's payload. */
const PAYLOAD_HARD_CAP_BYTES = 25 * 1024 * 1024;

/** [5265139831-l] Own-key names that can reach the real prototype chain via bracket/dot access. */
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively scans a value for forbidden own-key names ([5265139831-l]) at every
 * nesting level, not just the top level — the shallow guard the plugins repo carries
 * ([3764737442]) is intentionally narrower and stays a belt-and-suspenders layer; this
 * is the primary ingress defense, since it runs before any plugin sees the data.
 */
function containsForbiddenKey(value: unknown, seen: Set<unknown> = new Set()): boolean {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  if (seen.has(value)) {
    return false;
  }
  seen.add(value);
  for (const key of Object.getOwnPropertyNames(value)) {
    if (FORBIDDEN_KEYS.has(key)) {
      return true;
    }
    if (containsForbiddenKey((value as Record<string, unknown>)[key], seen)) {
      return true;
    }
  }
  return false;
}

/**
 * Byte-ish size of a payload via JSON.stringify, for the [5265139831-k] size cap.
 * Returns `undefined` if the payload can't be stringified (e.g. a circular
 * reference) — treated as a hard reject, since it can't safely reach postMessage
 * either.
 */
function computePayloadSize(data: unknown): number | undefined {
  try {
    return JSON.stringify(data)?.length ?? 0;
  } catch {
    return undefined;
  }
}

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
      (arg?: {
        data: unknown;
        pluginId: string;
        callerId?: string;
      }): Promise<{ status: 'ok' | 'error'; error?: PluginError }> => {
        const commandId = 'sf.metadata.viz.showVisualizerData';
        // [3765165712]/mega-(b): callerId is a self-declared, optional field a caller
        // may set for attribution in telemetry/toasts. VS Code's command API gives a
        // handler no way to verify who actually invoked it — this is best-effort
        // attribution ONLY, not an enforceable trust boundary. A malicious or careless
        // caller can omit or spoof it; do not rely on it for access control.
        const callerLabel = typeof arg?.callerId === 'string' ? arg.callerId : 'unknown caller';

        // Validate the arg shape; warn + no-op on anything malformed so a bad
        // caller can never throw across the command boundary. Reject a null OR
        // undefined `data` (both would make parseContent throw downstream), while
        // still admitting falsy-but-valid payloads like 0, '' or false. (Spelled
        // as an explicit === pair rather than `== null` because eslint `eqeqeq`
        // is 'always' with no null exception.)
        if (
          !arg ||
          typeof arg !== 'object' ||
          typeof arg.pluginId !== 'string' ||
          arg.pluginId.trim() === '' ||
          arg.data === null ||
          arg.data === undefined
        ) {
          // [3765160289] fire telemetry for the rejection itself — previously this
          // path returned with no telemetry at all, making an invalid-args caller
          // invisible.
          telemetry.sendEvent(
            'command.executed',
            { commandId, status: 'invalidArgs', callerId: callerLabel },
            {}
          );
          VSCodeHelpers.showWarning(
            `Visualize: invalid arguments from "${callerLabel}". Expected { data, pluginId }.`
          );
          return Promise.resolve({
            status: 'error',
            error: ErrorBuilder.create()
              .category(ErrorCategory.Configuration)
              .message('Invalid arguments. Expected { data, pluginId }.')
              .build(),
          });
        }

        // [3765161994] unknown-pluginId early check — reject before dispatch with a
        // targeted warning, instead of falling through to visualizeDataAndRender and
        // surfacing as the generic error panel.
        const plugin = engine.getPluginManager().getVisualizerPluginById(arg.pluginId);
        if (!plugin) {
          telemetry.sendEvent(
            'command.executed',
            { commandId, status: 'unknownPlugin', callerId: callerLabel },
            {}
          );
          VSCodeHelpers.showWarning(`Visualize: unknown plugin id "${arg.pluginId}".`);
          return Promise.resolve({
            status: 'error',
            error: ErrorBuilder.create()
              .category(ErrorCategory.Configuration)
              .message(`Unknown plugin id "${arg.pluginId}".`)
              .build(),
          });
        }

        // [5265139831-k] payload size cap — soft-warn (proceed) above the soft
        // threshold, hard-reject above the hard threshold. A payload that can't be
        // stringified (e.g. circular refs) is treated as a hard reject, since it
        // can't safely reach postMessage either.
        const payloadSize = computePayloadSize(arg.data);
        if (payloadSize === undefined || payloadSize > PAYLOAD_HARD_CAP_BYTES) {
          telemetry.sendEvent(
            'command.executed',
            { commandId, status: 'payloadTooLarge', callerId: callerLabel },
            payloadSize === undefined ? {} : { payloadSizeBytes: payloadSize }
          );
          VSCodeHelpers.showWarning(
            `Visualize: payload too large or not serializable from "${callerLabel}".`
          );
          return Promise.resolve({
            status: 'error',
            error: ErrorBuilder.create()
              .category(ErrorCategory.Configuration)
              .message('Payload exceeds the maximum allowed size or is not serializable.')
              .build(),
          });
        }
        if (payloadSize > PAYLOAD_SOFT_CAP_BYTES) {
          telemetry.sendEvent(
            'command.executed',
            { commandId, status: 'payloadLarge', callerId: callerLabel },
            { payloadSizeBytes: payloadSize }
          );
        }

        // [5265139831-l] recursive proto-pollution scan — reject the whole payload
        // (fail closed) rather than silently stripping keys, consistent with the
        // other guards above.
        if (containsForbiddenKey(arg.data)) {
          telemetry.sendEvent(
            'command.executed',
            { commandId, status: 'protoPollution', callerId: callerLabel },
            {}
          );
          VSCodeHelpers.showWarning(
            `Visualize: payload from "${callerLabel}" contains a forbidden key (__proto__/constructor/prototype).`
          );
          return Promise.resolve({
            status: 'error',
            error: ErrorBuilder.create()
              .category(ErrorCategory.Configuration)
              .message('Payload contains a forbidden key (__proto__/constructor/prototype).')
              .build(),
          });
        }

        return commandWrapper(
          commandId,
          telemetry,
          () =>
            engine.visualizeDataAndRender(arg.data, context.extensionUri, {
              pluginId: arg.pluginId,
            }),
          { entryPoint: 'externalExtension', callerId: callerLabel }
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

/**
 * Duck-types the {@link registerCommand}'s decision-#4 return shape
 * (`{ status: 'ok' | 'error'; error?: PluginError }`), used by
 * `sf.metadata.viz.showVisualizerData`. Commands that resolve `void` (every other
 * command registered in this file) never match, so their telemetry is unaffected.
 */
function isErrorResult(value: unknown): value is { status: 'error'; error?: unknown } {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { status?: unknown }).status === 'error'
  );
}

async function commandWrapper<T = void>(
  commandId: string,
  telemetry: ITelemetry,
  fn: () => Promise<T> | T,
  properties: Record<string, string> = {}
): Promise<T> {
  const start = Date.now();
  try {
    const result = await fn();
    if (isErrorResult(result)) {
      telemetry.sendEvent(
        'command.error',
        { commandId, status: 'error', ...properties },
        { executionTimeMs: Date.now() - start }
      );
      if (result.error !== undefined) {
        telemetry.sendException('command.error', result.error, { commandId, ...properties });
      }
      return result;
    }
    telemetry.sendEvent(
      'command.executed',
      { commandId, status: 'success', ...properties },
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
