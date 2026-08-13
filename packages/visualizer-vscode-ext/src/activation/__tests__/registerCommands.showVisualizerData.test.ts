/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { registerCommands } from '../registerCommands';

describe('registerCommands — sf.metadata.viz.showVisualizerData', () => {
  let context: any;
  let engine: any;
  let telemetry: any;
  // Map of commandId → handler captured at registration time.
  const handlers = new Map<string, (...args: any[]) => any>();

  beforeEach(() => {
    jest.clearAllMocks();
    handlers.clear();

    (vscode.commands.registerCommand as jest.Mock).mockImplementation(
      (command: string, callback: (...args: any[]) => any) => {
        handlers.set(command, callback);
        return { dispose: jest.fn() };
      }
    );
    (vscode.window.showWarningMessage as jest.Mock).mockReset();

    context = { subscriptions: [], extensionUri: vscode.Uri.file('/ext') };
    engine = {
      visualizeDataAndRender: jest.fn().mockResolvedValue({ status: 'ok' }),
      getLogger: jest.fn(() => ({ warn: jest.fn(), info: jest.fn() })),
      getPluginManager: jest.fn(() => ({
        getVisualizerPluginById: jest.fn(() => ({ metadata: { id: 'flowintent' } })),
      })),
      canVisualize: jest.fn(),
    };
    telemetry = { sendEvent: jest.fn(), sendException: jest.fn() };

    registerCommands(context, engine, telemetry);
  });

  it('registers the showVisualizerData command', () => {
    expect(handlers.has('sf.metadata.viz.showVisualizerData')).toBe(true);
  });

  it('routes a valid { data, pluginId } arg to engine.visualizeDataAndRender', async () => {
    const handler = handlers.get('sf.metadata.viz.showVisualizerData')!;
    const data = { kind: 'intent' };

    const result = await handler({ data, pluginId: 'flowintent' });

    expect(engine.visualizeDataAndRender).toHaveBeenCalledWith(data, context.extensionUri, {
      pluginId: 'flowintent',
    });
    expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
    expect(result).toEqual({ status: 'ok' });
  });

  // [3765160289] an invalid-args rejection must still be visible in telemetry.
  it('fires command.executed telemetry with status: invalidArgs on malformed args', async () => {
    const handler = handlers.get('sf.metadata.viz.showVisualizerData')!;

    const result = await handler({ pluginId: 'flowintent' } as any); // missing data

    expect(telemetry.sendEvent).toHaveBeenCalledWith(
      'command.executed',
      expect.objectContaining({
        commandId: 'sf.metadata.viz.showVisualizerData',
        status: 'invalidArgs',
      }),
      expect.anything()
    );
    expect(result.status).toBe('error');
  });

  // [3765165712]/mega-(b): a self-declared callerId is best-effort attribution, not a
  // trust boundary — but when supplied it must be logged in telemetry and shown in the toast.
  it('logs a supplied callerId in telemetry and interpolates it into the invalid-args toast', async () => {
    const handler = handlers.get('sf.metadata.viz.showVisualizerData')!;

    await handler({ pluginId: 'flowintent', callerId: 'com.acme.otherExtension' } as any);

    expect(telemetry.sendEvent).toHaveBeenCalledWith(
      'command.executed',
      expect.objectContaining({ status: 'invalidArgs', callerId: 'com.acme.otherExtension' }),
      expect.anything()
    );
    expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
      expect.stringContaining('com.acme.otherExtension')
    );
  });

  it('falls back to "unknown caller" in the toast when no callerId is supplied', async () => {
    const handler = handlers.get('sf.metadata.viz.showVisualizerData')!;

    await handler({ pluginId: 'flowintent' } as any); // missing data

    expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
      expect.stringContaining('unknown caller')
    );
  });

  // [3765161994] an unregistered pluginId must warn early and never reach
  // visualizeDataAndRender, rather than surfacing as the generic error panel.
  it('warns and no-ops on an unregistered pluginId without dispatching', async () => {
    // Handlers close over the `engine` object itself, not a snapshot of it — mutating
    // the mock here is picked up by the already-registered handler below.
    engine.getPluginManager = jest.fn(() => ({
      getVisualizerPluginById: jest.fn(() => undefined),
    }));
    const handler = handlers.get('sf.metadata.viz.showVisualizerData')!;

    const result = await handler({ data: { kind: 'intent' }, pluginId: 'no-such-plugin' });

    expect(engine.visualizeDataAndRender).not.toHaveBeenCalled();
    expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
      expect.stringContaining('unknown plugin id "no-such-plugin"')
    );
    expect(telemetry.sendEvent).toHaveBeenCalledWith(
      'command.executed',
      expect.objectContaining({ status: 'unknownPlugin' }),
      expect.anything()
    );
    expect(result.status).toBe('error');
  });

  // [5265139831-k] an oversized (or unserializable) payload must be rejected before
  // it ever reaches visualizeDataAndRender / parseContent.
  it('rejects an oversized payload before dispatching', async () => {
    const handler = handlers.get('sf.metadata.viz.showVisualizerData')!;
    const hugeData = { blob: 'x'.repeat(26 * 1024 * 1024) }; // > 25MB hard cap

    const result = await handler({ data: hugeData, pluginId: 'flowintent' });

    expect(engine.visualizeDataAndRender).not.toHaveBeenCalled();
    expect(telemetry.sendEvent).toHaveBeenCalledWith(
      'command.executed',
      expect.objectContaining({ status: 'payloadTooLarge' }),
      expect.anything()
    );
    expect(result.status).toBe('error');
  });

  it('soft-warns but still dispatches a payload above the soft cap and below the hard cap', async () => {
    const handler = handlers.get('sf.metadata.viz.showVisualizerData')!;
    const largeData = { blob: 'x'.repeat(6 * 1024 * 1024) }; // > 5MB soft, < 25MB hard

    await handler({ data: largeData, pluginId: 'flowintent' });

    expect(telemetry.sendEvent).toHaveBeenCalledWith(
      'command.executed',
      expect.objectContaining({ status: 'payloadLarge' }),
      expect.anything()
    );
    expect(engine.visualizeDataAndRender).toHaveBeenCalled();
  });

  // [5265139831-l] a nested (not just top-level) __proto__ key must be rejected —
  // and must never actually pollute Object.prototype.
  it('rejects a payload with a nested __proto__ key and never pollutes Object.prototype', async () => {
    const handler = handlers.get('sf.metadata.viz.showVisualizerData')!;
    const malicious = JSON.parse('{"nodes":[{"__proto__":{"polluted":true}}]}');

    const result = await handler({ data: malicious, pluginId: 'flowintent' });

    expect(engine.visualizeDataAndRender).not.toHaveBeenCalled();
    expect(telemetry.sendEvent).toHaveBeenCalledWith(
      'command.executed',
      expect.objectContaining({ status: 'protoPollution' }),
      expect.anything()
    );
    expect(result.status).toBe('error');
    expect(({} as any).polluted).toBeUndefined();
  });

  // decision #4 / mega-(g): the command must surface a structured failure instead of
  // reporting a bare success when the underlying render fails.
  it('propagates an error outcome from visualizeDataAndRender as { status: "error" }', async () => {
    const pluginError = { category: 'Rendering', message: 'boom' };
    engine.visualizeDataAndRender = jest.fn().mockResolvedValue({
      status: 'error',
      error: pluginError,
    });
    const handler = handlers.get('sf.metadata.viz.showVisualizerData')!;

    const result = await handler({ data: { kind: 'intent' }, pluginId: 'flowintent' });

    expect(result).toEqual({ status: 'error', error: pluginError });
    expect(telemetry.sendEvent).toHaveBeenCalledWith(
      'command.error',
      expect.objectContaining({ commandId: 'sf.metadata.viz.showVisualizerData' }),
      expect.anything()
    );
    expect(telemetry.sendException).toHaveBeenCalledWith(
      'command.error',
      pluginError,
      expect.anything()
    );
  });

  // [6546831] a null or undefined data value is a malformed payload: reject it up
  // front (friendly warning, no render) rather than passing it to parseContent.
  const nullishDataCases: Array<[string, unknown]> = [
    ['null data', { data: null, pluginId: 'flowintent' }],
    ['undefined data', { data: undefined, pluginId: 'flowintent' }],
  ];
  for (const [label, arg] of nullishDataCases) {
    it(`warns and no-ops when ${label}`, async () => {
      const handler = handlers.get('sf.metadata.viz.showVisualizerData')!;

      await handler(arg as any);

      expect(engine.visualizeDataAndRender).not.toHaveBeenCalled();
      expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
        expect.stringContaining('invalid arguments')
      );
    });
  }

  // Falsy-but-present payloads are still valid data — only null/undefined are rejected.
  const falsyValidCases: Array<[string, unknown]> = [
    ['zero', 0],
    ['empty string', ''],
    ['false', false],
  ];
  for (const [label, data] of falsyValidCases) {
    it(`still accepts a falsy-but-present data value: ${label}`, async () => {
      const handler = handlers.get('sf.metadata.viz.showVisualizerData')!;

      await handler({ data, pluginId: 'flowintent' });

      expect(engine.visualizeDataAndRender).toHaveBeenCalledWith(data, context.extensionUri, {
        pluginId: 'flowintent',
      });
      expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
    });
  }

  const malformedCases: Array<[string, unknown]> = [
    ['undefined arg', undefined],
    ['missing pluginId', { data: {} }],
    ['non-string pluginId', { data: {}, pluginId: 123 }],
    ['empty pluginId', { data: {}, pluginId: '   ' }],
    ['missing data key', { pluginId: 'flowintent' }],
    ['non-object arg', 'nope'],
  ];
  for (const [label, arg] of malformedCases) {
    it(`warns and no-ops on malformed args: ${label}`, async () => {
      const handler = handlers.get('sf.metadata.viz.showVisualizerData')!;

      await handler(arg as any);

      expect(engine.visualizeDataAndRender).not.toHaveBeenCalled();
      expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
        expect.stringContaining('invalid arguments')
      );
    });
  }
});
