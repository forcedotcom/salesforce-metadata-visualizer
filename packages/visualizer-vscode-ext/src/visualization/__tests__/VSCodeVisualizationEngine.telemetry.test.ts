/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import type {
  FileVisualizationResult,
  PayloadVisualizationResult,
  VisualizeDataOutcome,
} from '@salesforce/metadata-visualizer-core';
import { ErrorCategory } from '@salesforce/metadata-core-sdk';
import { VSCodeVisualizationEngine } from '../VSCodeVisualizationEngine';
import { WebviewHost } from '../webview/WebviewHost';

jest.mock('@salesforce/metadata-plugins', () => ({ getAllVisualizers: jest.fn(() => []) }));
jest.mock('../webview/WebviewHost');
(vscode.window as any).tabGroups = { all: [] };
(vscode.workspace as any).textDocuments = [];

function createMockHost() {
  const receiveHandlers: Array<{
    active: boolean;
    handler: (message: any) => Promise<void> | void;
    dispose: jest.Mock;
  }> = [];
  const panel = {
    webview: { asWebviewUri: jest.fn((uri: any) => uri), postMessage: jest.fn() },
    viewColumn: vscode.ViewColumn.One,
    onDidChangeViewState: jest.fn(),
    onDidDispose: jest.fn(() => ({ dispose: jest.fn() })),
  };
  return {
    showLoading: jest.fn(),
    showContent: jest.fn(),
    showUnsupported: jest.fn(),
    showUnsavedChanges: jest.fn(),
    setHeaderTitle: jest.fn(),
    setCurrentRenderId: jest.fn(),
    onDidReceiveMessage: jest.fn((handler) => {
      const registration = {
        active: true,
        handler,
        dispose: jest.fn(() => {
          registration.active = false;
        }),
      };
      receiveHandlers.push(registration);
      return registration;
    }),
    postMessage: jest.fn().mockResolvedValue(true),
    emitMessage: async (message: any) => {
      for (const registration of receiveHandlers) {
        if (registration.active) {
          await registration.handler(message);
        }
      }
    },
    dispose: jest.fn(),
    getPanel: jest.fn(() => panel),
  };
}

const VALID_EVENT = {
  schemaVersion: 1,
  name: 'vibeEdit.selection',
  properties: { action: 'add', elementType: 'field' },
  measurements: { count: 2 },
};

describe('VSCodeVisualizationEngine TELEMETRY_EVENT relay', () => {
  let engine: VSCodeVisualizationEngine;
  let host: ReturnType<typeof createMockHost>;
  let logger: any;
  let telemetry: any;
  let manager: any;
  let currentPanel: ReturnType<typeof createMockHost> | undefined;
  const extensionUri = vscode.Uri.file('/ext');
  const options = { pluginId: 'flowintent', claimedCallerId: 'salesforce.flowjam' };
  const plugin: any = {
    metadata: {
      id: 'flowintent',
      name: 'Flow Intent',
      displayName: 'Flow Intent',
      author: 'Test',
      filePatterns: [],
      payloadOnly: true,
    },
    getMetadataPluginInfo: jest.fn(),
    parser: { parse: jest.fn(), parseContent: jest.fn() },
    canHandle: jest.fn(() => false),
  };
  const payloadVisualization: PayloadVisualizationResult = {
    plugin,
    data: { parsed: true },
    source: { kind: 'payload', pluginId: 'flowintent' },
    rendered: { html: '<html>viz</html>' },
  };
  const payloadOutcome: VisualizeDataOutcome = { result: payloadVisualization, error: null };
  const filePlugin: any = {
    metadata: {
      id: 'flow',
      name: 'Flow',
      displayName: 'Flow',
      author: 'Test',
      filePatterns: ['.xml'],
    },
    parser: { parse: jest.fn() },
    canHandle: jest.fn(() => true),
  };
  const fileVisualization: FileVisualizationResult = {
    plugin: filePlugin,
    data: { parsed: true },
    source: { kind: 'file', filePath: '/file.xml' },
    rendered: { html: '<html>file viz</html>' },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (vscode.workspace.getConfiguration as jest.Mock).mockImplementation(() => ({
      get: jest.fn((_: string, defaultValue?: unknown) => defaultValue),
    }));
    plugin.getMetadataPluginInfo.mockReturnValue(plugin.metadata);
    host = createMockHost();
    currentPanel = undefined;
    Object.defineProperty(WebviewHost, 'currentPanel', {
      configurable: true,
      get: () => currentPanel,
    });
    (WebviewHost.createOrShow as jest.Mock).mockImplementation(() => {
      currentPanel ??= host;
      return currentPanel;
    });
    logger = {
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      success: jest.fn(),
      debug: jest.fn(),
      createChild: jest.fn().mockReturnThis(),
    };
    telemetry = {
      sendEvent: jest.fn(),
      sendException: jest.fn(),
      createChild: jest.fn().mockReturnThis(),
      startSpan: jest.fn(() => ({
        setAttribute: jest.fn(),
        recordError: jest.fn(),
        end: jest.fn(),
      })),
    };
    const context: any = {
      fileSystem: {
        exists: jest.fn().mockResolvedValue(false),
        join: jest.fn((...parts: string[]) => parts.join('/')),
        basename: jest.fn((value: string) => value.split('/').pop() ?? value),
        extname: jest.fn(() => ''),
        normalizePath: jest.fn((value: string) => value),
      },
      logger,
      telemetry,
      reactBuildsBasePath: '/react',
    };
    manager = {
      getVisualizerPluginById: jest.fn((id: string) => (id === 'flowintent' ? plugin : undefined)),
      findVisualizerPluginForFile: jest.fn(() => filePlugin),
      isSupportedFileForVisualization: jest.fn(() => true),
    };
    engine = new VSCodeVisualizationEngine(context, manager);
  });

  /** Telemetry sent for the relayed (iframe) events, excluding the extension's own. */
  const relayed = () =>
    telemetry.sendEvent.mock.calls.filter(([name]: [string]) => name === VALID_EVENT.name);

  async function renderPayload() {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(payloadOutcome);
    const result = await engine.visualizeDataAndRender({ nodes: [] }, extensionUri, options);
    if (!result.ok) {
      throw new Error('expected successful payload render');
    }
    return result;
  }

  async function renderFile() {
    jest.spyOn(engine, 'visualize').mockResolvedValue(fileVisualization);
    await engine.visualizeAndRender(vscode.Uri.file('/file.xml'), extensionUri);
    return host.setCurrentRenderId.mock.calls[
      host.setCurrentRenderId.mock.calls.length - 1
    ][0] as string;
  }

  it('forwards a valid file-target event with the host-resolved pluginId and the sessionId', async () => {
    const renderId = await renderFile();
    const sessionId = telemetry.sendEvent.mock.calls.find(
      ([name]: [string]) => name === 'session.started'
    )[1].sessionId;

    await host.emitMessage({ type: 'TELEMETRY_EVENT', renderId, payload: VALID_EVENT });

    expect(relayed()).toHaveLength(1);
    expect(relayed()[0]).toEqual([
      'vibeEdit.selection',
      { action: 'add', elementType: 'field', pluginId: 'flow', sessionId },
      { count: 2 },
    ]);
    expect(manager.findVisualizerPluginForFile).toHaveBeenCalledWith('/file.xml');
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('uses the payload target pluginId for payload renders', async () => {
    const result = await renderPayload();

    await host.emitMessage({
      type: 'TELEMETRY_EVENT',
      renderId: result.renderId,
      payload: VALID_EVENT,
    });

    expect(relayed()).toHaveLength(1);
    expect(relayed()[0][1]).toMatchObject({ pluginId: 'flowintent' });
  });

  it("reports 'unknown' when no plugin claims the file", async () => {
    const renderId = await renderFile();
    manager.findVisualizerPluginForFile.mockReturnValue(undefined);

    await host.emitMessage({ type: 'TELEMETRY_EVENT', renderId, payload: VALID_EVENT });

    expect(relayed()[0][1]).toMatchObject({ pluginId: 'unknown' });
  });

  it('does not let the iframe spoof host attribution', async () => {
    const result = await renderPayload();

    await host.emitMessage({
      type: 'TELEMETRY_EVENT',
      renderId: result.renderId,
      payload: {
        ...VALID_EVENT,
        properties: { ...VALID_EVENT.properties, pluginId: 'spoofed', sessionId: 'spoofed' },
      },
    });

    expect(relayed()).toHaveLength(0);
    expect(JSON.stringify(telemetry.sendEvent.mock.calls)).not.toContain('spoofed');
  });

  it.each([
    ['a missing payload', undefined],
    ['an unknown event name', { ...VALID_EVENT, name: 'viz.somethingElse' }],
    ['an out-of-range count', { ...VALID_EVENT, measurements: { count: 1_000_000 } }],
    [
      'free text in a property',
      { ...VALID_EVENT, properties: { action: 'My secret field', elementType: 'field' } },
    ],
  ])('drops %s quietly: no sendEvent, no warn, one debug', async (_label, payload) => {
    const result = await renderPayload();
    logger.debug.mockClear();

    await host.emitMessage({ type: 'TELEMETRY_EVENT', renderId: result.renderId, payload });

    expect(relayed()).toHaveLength(0);
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
    expect(logger.debug).toHaveBeenCalledTimes(1);
    expect(logger.debug).toHaveBeenCalledWith('Dropped telemetry event (invalid)');
  });

  it('counts an unknown elementType as other and never forwards the text', async () => {
    const result = await renderPayload();

    await host.emitMessage({
      type: 'TELEMETRY_EVENT',
      renderId: result.renderId,
      payload: {
        ...VALID_EVENT,
        properties: { action: 'add', elementType: 'My secret field' },
      },
    });

    expect(relayed()).toHaveLength(1);
    expect(relayed()[0][1]).toMatchObject({ action: 'add', elementType: 'other' });
    expect(JSON.stringify(telemetry.sendEvent.mock.calls)).not.toContain('secret');
  });

  it('drops events with a stale or missing renderId', async () => {
    await renderPayload();

    await host.emitMessage({ type: 'TELEMETRY_EVENT', renderId: 'stale', payload: VALID_EVENT });
    await host.emitMessage({ type: 'TELEMETRY_EVENT', payload: VALID_EVENT });

    expect(relayed()).toHaveLength(0);
  });

  it('drops events once the render is no longer showing plugin content', async () => {
    const result = await renderPayload();

    // A current-render plugin error swaps the view to the error page.
    await host.emitMessage({
      type: 'PLUGIN_ERROR',
      renderId: result.renderId,
      payload: { category: ErrorCategory.Rendering, message: 'boom' },
    });
    logger.debug.mockClear();

    await host.emitMessage({
      type: 'TELEMETRY_EVENT',
      renderId: result.renderId,
      payload: VALID_EVENT,
    });

    expect(relayed()).toHaveLength(0);
    expect(logger.debug).toHaveBeenCalledWith('Ignored telemetry event outside plugin content');
  });

  it('rate-limits a flood, and a new render gets a fresh budget', async () => {
    const first = await renderPayload();

    for (let i = 0; i < 400; i += 1) {
      await host.emitMessage({
        type: 'TELEMETRY_EVENT',
        renderId: first.renderId,
        payload: VALID_EVENT,
      });
    }
    expect(relayed()).toHaveLength(300);

    const second = await engine.visualizeDataAndRender({ nodes: [] }, extensionUri, options);
    if (!second.ok) {
      throw new Error('expected successful payload render');
    }
    await host.emitMessage({
      type: 'TELEMETRY_EVENT',
      renderId: second.renderId,
      payload: VALID_EVENT,
    });
    expect(relayed()).toHaveLength(301);
  });

  it('leaves PLUGIN_ERROR handling and its IFRAME_ERROR telemetry unchanged', async () => {
    const result = await renderPayload();

    await host.emitMessage({
      type: 'PLUGIN_ERROR',
      renderId: result.renderId,
      payload: { category: ErrorCategory.Rendering, message: 'current private detail' },
    });

    expect(host.showContent).toHaveBeenCalledTimes(2);
    expect(telemetry.sendEvent).toHaveBeenCalledWith('visualization.data.iframeError', {
      pluginId: 'flowintent',
      claimedCallerId: 'salesforce.flowjam',
      category: ErrorCategory.Rendering,
    });
  });
});
