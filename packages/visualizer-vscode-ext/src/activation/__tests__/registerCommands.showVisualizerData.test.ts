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
      visualizeDataAndRender: jest.fn().mockResolvedValue(undefined),
      getLogger: jest.fn(() => ({ warn: jest.fn(), info: jest.fn() })),
      getPluginManager: jest.fn(),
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

    await handler({ data, pluginId: 'flowintent' });

    expect(engine.visualizeDataAndRender).toHaveBeenCalledWith(data, context.extensionUri, {
      pluginId: 'flowintent',
    });
    expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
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
