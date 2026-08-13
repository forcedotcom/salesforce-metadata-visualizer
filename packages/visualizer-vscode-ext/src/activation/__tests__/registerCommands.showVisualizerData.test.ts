/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { registerCommands } from '../registerCommands';

describe('registerCommands — sf.metadata.viz.showVisualizerData', () => {
  const handlers = new Map<string, (...args: any[]) => any>();
  let engine: any;
  let telemetry: any;

  beforeEach(() => {
    jest.clearAllMocks();
    handlers.clear();
    (vscode.commands.registerCommand as jest.Mock).mockImplementation((id, handler) => {
      handlers.set(id, handler);
      return { dispose: jest.fn() };
    });
    (vscode.extensions.getExtension as jest.Mock).mockReturnValue({ isActive: true });
    const plugin = {
      metadata: { id: 'flowintent', payloadOnly: true },
      parser: { parseContent: jest.fn() },
    };
    engine = {
      visualizeDataAndRender: jest.fn().mockResolvedValue({ ok: true, renderId: 'r1' }),
      getLogger: jest.fn(() => ({ warn: jest.fn(), info: jest.fn() })),
      getPluginManager: jest.fn(() => ({ getVisualizerPluginById: jest.fn(() => plugin) })),
      canVisualize: jest.fn(),
    };
    telemetry = { sendEvent: jest.fn(), sendException: jest.fn() };
    registerCommands(
      { subscriptions: [], extensionUri: vscode.Uri.file('/ext') } as any,
      engine,
      telemetry
    );
  });

  it('returns the engine result and passes validated caller identity', async () => {
    const data = { kind: 'intent' };
    const result = await handlers.get('sf.metadata.viz.showVisualizerData')!({
      data,
      pluginId: 'flowintent',
      callerId: 'salesforce.salesforcedx-vscode-flow-jam',
    });
    expect(result).toEqual({ ok: true, renderId: 'r1' });
    expect(engine.visualizeDataAndRender).toHaveBeenCalledWith(data, expect.anything(), {
      pluginId: 'flowintent',
      callerId: 'salesforce.salesforcedx-vscode-flow-jam',
    });
  });

  it('returns invalid_arguments without a toast or panel mutation', async () => {
    const result = await handlers.get('sf.metadata.viz.showVisualizerData')!({
      data: {},
      pluginId: 'flowintent',
    });
    expect(result).toEqual({ ok: false, code: 'invalid_arguments' });
    expect(engine.visualizeDataAndRender).not.toHaveBeenCalled();
    expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
  });

  it('rejects a caller that is not an installed extension', async () => {
    (vscode.extensions.getExtension as jest.Mock).mockReturnValue(undefined);
    const result = await handlers.get('sf.metadata.viz.showVisualizerData')!({
      data: {},
      pluginId: 'flowintent',
      callerId: 'unknown.caller',
    });
    expect(result.code).toBe('caller_not_installed');
    expect(engine.visualizeDataAndRender).not.toHaveBeenCalled();
  });

  it('rejects unsafe nested accessors without evaluating them', async () => {
    const getter = jest.fn(() => 'secret');
    const nested = {};
    Object.defineProperty(nested, 'label', { get: getter, enumerable: true });
    const result = await handlers.get('sf.metadata.viz.showVisualizerData')!({
      data: { nested },
      pluginId: 'flowintent',
      callerId: 'salesforce.salesforcedx-vscode-flow-jam',
    });
    expect(result.code).toBe('unsafe_payload');
    expect(getter).not.toHaveBeenCalled();
  });
});
