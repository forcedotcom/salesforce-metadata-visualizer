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

const mockIsEinsteinEnabled = jest.fn();

jest.mock('@salesforce/metadata-plugins', () => ({ getAllVisualizers: jest.fn(() => []) }));
jest.mock('../webview/WebviewHost');
jest.mock('../../services/ConnectedOrgEinsteinCapabilityService', () => ({
  ConnectedOrgEinsteinCapabilityService: jest.fn().mockImplementation(() => ({
    isEnabled: mockIsEinsteinEnabled,
  })),
}));
(vscode.window as any).tabGroups = { all: [] };
(vscode.workspace as any).textDocuments = [];

const VIBES_EXTENSION_ID = 'salesforce.salesforcedx-einstein-gpt';

function createMockHost() {
  const receiveHandlers: Array<{
    active: boolean;
    handler: (message: any) => Promise<void> | void;
    dispose: jest.Mock;
  }> = [];
  let disposeHandler: (() => void) | undefined;
  const panel = {
    webview: { asWebviewUri: jest.fn((uri: any) => uri), postMessage: jest.fn() },
    viewColumn: vscode.ViewColumn.One,
    onDidChangeViewState: jest.fn(),
    onDidDispose: jest.fn((handler) => {
      disposeHandler = handler;
      return { dispose: jest.fn() };
    }),
  };
  const host = {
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
    emitDispose: () => disposeHandler?.(),
    dispose: jest.fn(() => disposeHandler?.()),
    getPanel: jest.fn(() => panel),
    receiveHandlers,
  };
  return host;
}

describe('VSCodeVisualizationEngine payload generations', () => {
  let engine: VSCodeVisualizationEngine;
  let host: ReturnType<typeof createMockHost>;
  let logger: any;
  let telemetry: any;
  let manager: any;
  let currentPanel: ReturnType<typeof createMockHost> | undefined;
  let selectToEditEnabled: boolean | undefined;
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
  const visualization: PayloadVisualizationResult = {
    plugin,
    data: { parsed: true },
    source: { kind: 'payload', pluginId: 'flowintent' },
    rendered: { html: '<html>viz</html>' },
  };
  const success: VisualizeDataOutcome = { result: visualization, error: null };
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
    selectToEditEnabled = false;
    mockIsEinsteinEnabled.mockResolvedValue(true);
    (vscode.extensions.getExtension as jest.Mock).mockReturnValue({ isActive: true });
    (vscode.workspace.getConfiguration as jest.Mock).mockImplementation(() => ({
      get: jest.fn((key: string, defaultValue?: unknown) =>
        key === 'enableSelectToEdit' ? (selectToEditEnabled ?? defaultValue) : defaultValue
      ),
    }));
    delete plugin.metadata.trustedSources;
    delete plugin.metadata.payloadTrustedSources;
    delete filePlugin.metadata.trustedSources;
    delete filePlugin.metadata.payloadTrustedSources;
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
    plugin.getMetadataPluginInfo.mockReturnValue(plugin.metadata);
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

  it('returns a render id, sets a source-aware header, and paints once', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    const result = await engine.visualizeDataAndRender({ nodes: [] }, extensionUri, options);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error('expected successful payload render');
    }
    expect(result.updateToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(host.setHeaderTitle).toHaveBeenCalledWith('Flow Intent');
    expect(host.setCurrentRenderId).toHaveBeenCalledWith(expect.any(String));
    expect(host.showContent).toHaveBeenCalledTimes(1);
    expect(engine.activeVizPaths).toEqual([]);
    expect(
      JSON.stringify([
        host.setCurrentRenderId.mock.calls,
        host.showContent.mock.calls,
        host.postMessage.mock.calls,
        telemetry.sendEvent.mock.calls,
      ])
    ).not.toContain(result.updateToken);
  });

  it('rotates the private update capability for every payload render', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    const first = await engine.visualizeDataAndRender({}, extensionUri, options);
    const second = await engine.visualizeDataAndRender({}, extensionUri, options);
    if (!first.ok || !second.ok) {
      throw new Error('expected successful payload renders');
    }

    expect(second.updateToken).not.toBe(first.updateToken);
    expect(engine.authorizePayloadUpdate(first.renderId, first.updateToken)).toEqual({
      ok: false,
      code: 'stale_render',
    });
    expect(engine.authorizePayloadUpdate(second.renderId, first.updateToken)).toEqual({
      ok: false,
      code: 'unauthorized',
    });
    expect(engine.authorizePayloadUpdate(second.renderId, second.updateToken)).toEqual({
      ok: true,
      pluginId: 'flowintent',
      claimedCallerId: 'salesforce.flowjam',
      updateToken: second.updateToken,
    });
  });

  it('fails closed when the stored update capability is not a Buffer', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    const result = await engine.visualizeDataAndRender({}, extensionUri, options);
    if (!result.ok) {
      throw new Error('expected successful payload render');
    }

    const ticket = (engine as any).currentTicket;
    const tokenBytes = Buffer.from(result.updateToken, 'base64url');
    for (const malformedToken of [
      result.updateToken,
      'A'.repeat(32),
      new Uint8Array(tokenBytes),
      null,
      undefined,
    ]) {
      ticket.updateToken = malformedToken;
      expect(engine.authorizePayloadUpdate(result.renderId, result.updateToken)).toEqual({
        ok: false,
        code: 'unauthorized',
      });
    }
  });

  it('clears a malformed stored update capability during revocation', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    const first = await engine.visualizeDataAndRender({}, extensionUri, options);
    if (!first.ok) {
      throw new Error('expected successful payload render');
    }

    const firstTicket = (engine as any).currentTicket;
    firstTicket.updateToken = 'A'.repeat(32);

    await expect(engine.visualizeDataAndRender({}, extensionUri, options)).resolves.toEqual(
      expect.objectContaining({ ok: true })
    );
    expect(firstTicket.updateToken).toBeUndefined();
  });

  for (const setting of [true, undefined]) {
    it(`includes selectable nodes when Select to Edit is ${setting}`, async () => {
      selectToEditEnabled = setting;
      const selectableNodes = [{ id: 'node-1', type: 'node', apiName: 'Start' }];
      jest.spyOn(engine, 'visualizeData').mockResolvedValue({
        result: { ...visualization, selectableNodes },
        error: null,
      });
      const result = await engine.visualizeDataAndRender({}, extensionUri, options);
      if (!result.ok) {
        throw new Error('expected successful payload render');
      }

      await host.emitMessage({ type: 'REQUEST_PLUGIN_DATA', renderId: result.renderId });

      const response = host.postMessage.mock.calls.find(
        ([message]) => message.type === 'PLUGIN_DATA_RESPONSE'
      )?.[0];
      expect(response?.payload.selectableNodes).toEqual(selectableNodes);
    });
  }

  it('omits selectable nodes when Agentforce Vibes is not installed', async () => {
    selectToEditEnabled = true;
    (vscode.extensions.getExtension as jest.Mock).mockImplementation((id: string) =>
      id === VIBES_EXTENSION_ID ? undefined : { isActive: true }
    );
    const selectableNodes = [{ id: 'node-1', type: 'node', apiName: 'Start' }];
    jest.spyOn(engine, 'visualizeData').mockResolvedValue({
      result: { ...visualization, selectableNodes },
      error: null,
    });
    const result = await engine.visualizeDataAndRender({}, extensionUri, options);
    if (!result.ok) {
      throw new Error('expected successful payload render');
    }

    await host.emitMessage({ type: 'REQUEST_PLUGIN_DATA', renderId: result.renderId });

    const response = host.postMessage.mock.calls.find(
      ([message]) => message.type === 'PLUGIN_DATA_RESPONSE'
    )?.[0];
    expect(response?.payload.selectableNodes).toBeUndefined();
  });

  it('omits selectable nodes when the connected org is not Einstein-enabled', async () => {
    selectToEditEnabled = true;
    mockIsEinsteinEnabled.mockResolvedValue(false);
    const selectableNodes = [{ id: 'node-1', type: 'node', apiName: 'Start' }];
    jest.spyOn(engine, 'visualizeData').mockResolvedValue({
      result: { ...visualization, selectableNodes },
      error: null,
    });
    const result = await engine.visualizeDataAndRender({}, extensionUri, options);
    if (!result.ok) {
      throw new Error('expected successful payload render');
    }

    await host.emitMessage({ type: 'REQUEST_PLUGIN_DATA', renderId: result.renderId });

    const response = host.postMessage.mock.calls.find(
      ([message]) => message.type === 'PLUGIN_DATA_RESPONSE'
    )?.[0];
    expect(response?.payload.selectableNodes).toBeUndefined();
  });

  it('omits selectable nodes while Select to Edit is disabled', async () => {
    const selectableNodes = [{ id: 'node-1', type: 'node', apiName: 'Start' }];
    jest.spyOn(engine, 'visualizeData').mockResolvedValue({
      result: { ...visualization, selectableNodes },
      error: null,
    });
    const result = await engine.visualizeDataAndRender({}, extensionUri, options);
    if (!result.ok) {
      throw new Error('expected successful payload render');
    }

    await host.emitMessage({ type: 'REQUEST_PLUGIN_DATA', renderId: result.renderId });

    const response = host.postMessage.mock.calls.find(
      ([message]) => message.type === 'PLUGIN_DATA_RESPONSE'
    )?.[0];
    expect(response?.payload.selectableNodes).toBeUndefined();
  });

  it('omits selectable nodes from payload updates while Select to Edit is disabled', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    const initial = await engine.visualizeDataAndRender({ nodes: [] }, extensionUri, options);
    if (!initial.ok) {
      throw new Error('expected successful payload render');
    }
    host.postMessage.mockClear();
    jest.spyOn(engine, 'parseAndValidateData').mockResolvedValue({
      result: {
        plugin,
        data: { parsed: 'updated' },
        source: { kind: 'payload', pluginId: 'flowintent' },
        selectableNodes: [{ id: 'node-1', type: 'node', apiName: 'Start' }],
      },
      error: null,
    });

    await expect(
      engine.updateVisualizerData(
        { version: 1 },
        { renderId: initial.renderId, updateToken: initial.updateToken }
      )
    ).resolves.toEqual({ ok: true, renderId: initial.renderId, revision: 1 });
    expect(host.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'PLUGIN_DATA_UPDATE',
        payload: expect.objectContaining({ selectableNodes: undefined }),
      })
    );

    host.postMessage.mockClear();
    await host.emitMessage({ type: 'REQUEST_PLUGIN_DATA', renderId: initial.renderId });
    expect(host.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'PLUGIN_DATA_RESPONSE',
        payload: expect.objectContaining({ selectableNodes: undefined }),
      })
    );
  });

  it('rejects edit submissions after Select to Edit is disabled', async () => {
    selectToEditEnabled = true;
    jest.spyOn(engine, 'visualizeData').mockResolvedValue({
      result: {
        ...visualization,
        selectableNodes: [{ id: 'node-1', type: 'node', apiName: 'Start' }],
      },
      error: null,
    });
    const result = await engine.visualizeDataAndRender({}, extensionUri, options);
    if (!result.ok) {
      throw new Error('expected successful payload render');
    }
    selectToEditEnabled = false;
    host.postMessage.mockClear();

    await host.emitMessage({
      type: 'SUBMIT_EDIT',
      renderId: result.renderId,
      requestId: 'request-1',
      payload: { prompt: 'Rename Start', attachments: [] },
    });

    expect(host.postMessage).toHaveBeenCalledWith({
      type: 'SUBMIT_EDIT_RESULT',
      renderId: result.renderId,
      payload: {
        requestId: 'request-1',
        result: {
          delivered: false,
          channel: 'none',
          detail: 'Select to Edit is disabled in Metadata Visualizer settings',
        },
      },
    });
  });

  it('cancels a pending edit handoff when Select to Edit is disabled', async () => {
    selectToEditEnabled = true;
    jest.spyOn(engine, 'visualizeData').mockResolvedValue({
      result: {
        ...visualization,
        selectableNodes: [{ id: 'node-1', type: 'node', apiName: 'Start' }],
      },
      error: null,
    });
    const result = await engine.visualizeDataAndRender({}, extensionUri, options);
    if (!result.ok) {
      throw new Error('expected successful payload render');
    }
    jest
      .spyOn((engine as any).vibeEdit, 'handleSubmitEdit')
      .mockImplementation(async (...args: unknown[]) => {
        const canSubmit = args[2] as () => boolean;
        selectToEditEnabled = false;
        return canSubmit()
          ? { delivered: true, channel: 'vibes.submit' }
          : { delivered: false, channel: 'none', detail: 'edit submission superseded' };
      });
    host.postMessage.mockClear();

    await host.emitMessage({
      type: 'SUBMIT_EDIT',
      renderId: result.renderId,
      requestId: 'request-1',
      payload: { prompt: 'Rename Start', attachments: [] },
    });

    expect(host.postMessage).toHaveBeenCalledWith({
      type: 'SUBMIT_EDIT_RESULT',
      renderId: result.renderId,
      payload: {
        requestId: 'request-1',
        result: {
          delivered: false,
          channel: 'none',
          detail: 'edit submission superseded',
        },
      },
    });
  });

  it('serializes duplicate edit submissions before resolving org capability', async () => {
    selectToEditEnabled = true;
    jest.spyOn(engine, 'visualizeData').mockResolvedValue({
      result: {
        ...visualization,
        selectableNodes: [{ id: 'node-1', type: 'node', apiName: 'Start' }],
      },
      error: null,
    });
    const result = await engine.visualizeDataAndRender({}, extensionUri, options);
    if (!result.ok) {
      throw new Error('expected successful payload render');
    }
    let resolveCapability!: (value: boolean) => void;
    const capability = mockIsEinsteinEnabled.mockImplementation(
      () => new Promise<boolean>((resolve) => (resolveCapability = resolve))
    );
    capability.mockClear();
    host.postMessage.mockClear();

    const first = host.emitMessage({
      type: 'SUBMIT_EDIT',
      renderId: result.renderId,
      requestId: 'request-1',
      payload: { prompt: 'Rename Start', attachments: [] },
    });
    const second = host.emitMessage({
      type: 'SUBMIT_EDIT',
      renderId: result.renderId,
      requestId: 'request-2',
      payload: { prompt: 'Rename Start again', attachments: [] },
    });

    expect(capability).toHaveBeenCalledTimes(1);
    await second;
    expect(host.postMessage).toHaveBeenCalledWith({
      type: 'SUBMIT_EDIT_RESULT',
      renderId: result.renderId,
      payload: {
        requestId: 'request-2',
        result: { delivered: false, channel: 'none', detail: 'Another edit is still being sent' },
      },
    });

    resolveCapability(false);
    await first;
    expect(host.postMessage).toHaveBeenCalledWith({
      type: 'SUBMIT_EDIT_RESULT',
      renderId: result.renderId,
      payload: {
        requestId: 'request-1',
        result: {
          delivered: false,
          channel: 'none',
          detail: 'Connect to an Einstein-enabled org to use Select to Edit',
        },
      },
    });
  });

  it('uses only the separately reviewed payload CSP sources from cached metadata', async () => {
    plugin.metadata.trustedSources = { scripts: ['https://file-only.example.com'] };
    plugin.metadata.payloadTrustedSources = { scripts: ['https://payload.example.com'] };
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);

    await engine.visualizeDataAndRender({ nodes: [] }, extensionUri, options);

    expect(host.showContent).toHaveBeenCalledWith('<html>viz</html>', {
      scripts: ['https://payload.example.com'],
    });
    expect(plugin.getMetadataPluginInfo).not.toHaveBeenCalled();
  });

  it('discards all malformed payload CSP sources and renders with the default CSP', async () => {
    plugin.metadata.payloadTrustedSources = {
      scripts: ['https://valid-but-discarded.example.com', 42],
    };
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);

    await expect(
      engine.visualizeDataAndRender({ nodes: [] }, extensionUri, options)
    ).resolves.toEqual({
      ok: true,
      renderId: expect.any(String),
      updateToken: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
    });

    expect(host.showContent).toHaveBeenCalledWith('<html>viz</html>', undefined);
    expect(logger.warn).toHaveBeenCalledWith(
      'Ignoring invalid payloadTrustedSources for plugin flowintent; using the default CSP.'
    );
    expect(telemetry.sendEvent).toHaveBeenCalledWith(
      'visualization.trustedSources.invalidMetadata',
      {
        pluginId: 'flowintent',
        sourceKind: 'payload',
        fieldName: 'payloadTrustedSources',
      }
    );
    expect(JSON.stringify([logger.warn.mock.calls, telemetry.sendEvent.mock.calls])).not.toContain(
      'valid-but-discarded.example.com'
    );
  });

  it('discards malformed file CSP sources and renders with the default CSP', async () => {
    filePlugin.metadata.trustedSources = {
      styles: 'https://not-an-array.example.com',
    };
    jest.spyOn(engine, 'visualize').mockResolvedValue(fileVisualization);

    await engine.visualizeAndRender(vscode.Uri.file('/file.xml'), extensionUri);

    expect(host.showContent).toHaveBeenCalledWith('<html>file viz</html>', undefined);
    expect(logger.warn).toHaveBeenCalledWith(
      'Ignoring invalid trustedSources for plugin flow; using the default CSP.'
    );
    expect(telemetry.sendEvent).toHaveBeenCalledWith(
      'visualization.trustedSources.invalidMetadata',
      {
        pluginId: 'flow',
        sourceKind: 'file',
        fieldName: 'trustedSources',
      }
    );
  });

  it('returns a sanitized plugin failure and paints the production error card without Retry', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue({
      result: null,
      error: {
        category: ErrorCategory.Validation,
        message: 'contains private content',
        context: { phase: 'validation', sourceKind: 'payload' },
      },
    });
    const result = await engine.visualizeDataAndRender({}, extensionUri, options);
    expect(result).toEqual({
      ok: false,
      code: 'plugin_error',
      error: { category: ErrorCategory.Validation, phase: 'validation' },
    });
    expect(host.showContent).toHaveBeenCalledTimes(1);
    const errorHtml = host.showContent.mock.calls[0][0] as string;
    expect(errorHtml).not.toContain('Retry');
    expect(errorHtml).toContain('Close');
    expect(errorHtml).toContain('closeVisualizer');
    expect(errorHtml).not.toContain('section-label">File');
    expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
    expect((engine as any).currentTicket.updateToken).toBeUndefined();
  });

  it('keeps a payload plugin failure structured when its error card cannot be painted', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue({
      result: null,
      error: {
        category: ErrorCategory.Validation,
        message: 'private validation detail',
        context: { phase: 'validation', sourceKind: 'payload' },
      },
    });
    host.showContent.mockImplementation(() => {
      throw new Error('error card paint failed');
    });

    const result = await engine.visualizeDataAndRender({}, extensionUri, options);

    expect(result).toEqual({
      ok: false,
      code: 'plugin_error',
      error: { category: ErrorCategory.Validation, phase: 'validation' },
    });
    expect(telemetry.sendEvent).toHaveBeenCalledWith('visualization.data.displayError', {
      pluginId: 'flowintent',
      claimedCallerId: 'salesforce.flowjam',
      category: ErrorCategory.Rendering,
      phase: 'errorCard',
      reason: 'paint_failed',
    });
    expect(logger.error).toHaveBeenCalledWith('Failed to display payload error panel (Error).');
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('error card paint failed');
  });

  it('normalizes a payload display failure, clears data, and attempts the error card once', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    host.showContent.mockImplementationOnce(() => {
      throw new TypeError('webview paint failed with private detail');
    });

    const result = await engine.visualizeDataAndRender({}, extensionUri, options);

    expect(result).toEqual({
      ok: false,
      code: 'plugin_error',
      error: { category: ErrorCategory.Rendering, phase: 'display' },
    });
    expect(host.showContent).toHaveBeenCalledTimes(2);
    expect(telemetry.sendEvent).toHaveBeenCalledWith('visualization.data.displayError', {
      pluginId: 'flowintent',
      claimedCallerId: 'salesforce.flowjam',
      category: ErrorCategory.Rendering,
      phase: 'display',
      reason: 'paint_failed',
    });
    expect(logger.error).toHaveBeenCalledWith(
      'Failed to display in-memory visualization (TypeError).'
    );
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain(
      'webview paint failed with private detail'
    );
  });

  it('lets only the newest concurrent payload paint', async () => {
    let resolveFirst!: (value: VisualizeDataOutcome) => void;
    const firstOutcome = new Promise<VisualizeDataOutcome>((resolve) => (resolveFirst = resolve));
    jest
      .spyOn(engine, 'visualizeData')
      .mockReturnValueOnce(firstOutcome)
      .mockResolvedValueOnce(success);
    const first = engine.visualizeDataAndRender({ order: 1 }, extensionUri, options);
    await new Promise((resolve) => setImmediate(resolve));
    const second = engine.visualizeDataAndRender({ order: 2 }, extensionUri, options);
    await second;
    resolveFirst(success);
    expect(await first).toEqual({ ok: false, code: 'superseded' });
    expect(host.showContent).toHaveBeenCalledTimes(1);
  });

  it('lets the newer payload win when concurrent requests use different plugin ids', async () => {
    const secondPlugin: any = {
      ...plugin,
      metadata: {
        ...plugin.metadata,
        id: 'payload-two',
        name: 'Payload Two',
        displayName: 'Payload Two',
      },
      parser: { parse: jest.fn(), parseContent: jest.fn() },
    };
    const secondSuccess: VisualizeDataOutcome = {
      result: {
        plugin: secondPlugin,
        data: { parsed: 'second' },
        source: { kind: 'payload', pluginId: 'payload-two' },
        rendered: { html: '<html>second viz</html>' },
      },
      error: null,
    };
    manager.getVisualizerPluginById.mockImplementation((id: string) =>
      id === 'flowintent' ? plugin : id === 'payload-two' ? secondPlugin : undefined
    );
    let resolveFirst!: (value: VisualizeDataOutcome) => void;
    jest
      .spyOn(engine, 'visualizeData')
      .mockReturnValueOnce(
        new Promise<VisualizeDataOutcome>((resolve) => {
          resolveFirst = resolve;
        })
      )
      .mockResolvedValueOnce(secondSuccess);

    const first = engine.visualizeDataAndRender({ order: 1 }, extensionUri, options);
    await new Promise((resolve) => setImmediate(resolve));
    const second = engine.visualizeDataAndRender({ order: 2 }, extensionUri, {
      pluginId: 'payload-two',
      claimedCallerId: 'salesforce.flowjam',
    });

    await expect(second).resolves.toEqual({
      ok: true,
      renderId: expect.any(String),
      updateToken: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
    });
    resolveFirst(success);
    await expect(first).resolves.toEqual({ ok: false, code: 'superseded' });
    expect(host.showContent).toHaveBeenCalledTimes(1);
    expect(host.setHeaderTitle).toHaveBeenLastCalledWith('Payload Two');
  });

  it('registers the panel dispose hook once across repeated renders', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);

    await engine.visualizeDataAndRender({ order: 1 }, extensionUri, options);
    await engine.visualizeDataAndRender({ order: 2 }, extensionUri, options);

    expect(host.getPanel().onDidDispose).toHaveBeenCalledTimes(1);
  });

  it('emits session.started once across file, payload, and file paints in one panel', async () => {
    jest.spyOn(engine, 'visualize').mockResolvedValue(fileVisualization);
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);

    await engine.visualizeAndRender(vscode.Uri.file('/file.xml'), extensionUri);
    await engine.visualizeDataAndRender({ nodes: [] }, extensionUri, options);
    await engine.visualizeAndRender(vscode.Uri.file('/file.xml'), extensionUri);

    const started = telemetry.sendEvent.mock.calls.filter(
      ([name]: [string]) => name === 'session.started'
    );
    expect(started).toHaveLength(1);
  });

  it('keeps active paths while the same file refresh is in flight', async () => {
    const visualize = jest.spyOn(engine, 'visualize').mockResolvedValue(fileVisualization);
    await engine.visualizeAndRender(vscode.Uri.file('/file.xml'), extensionUri);
    expect(engine.activeVizPaths).toEqual(['/file.xml']);

    let resolveRefresh!: (value: FileVisualizationResult) => void;
    visualize.mockReturnValueOnce(
      new Promise<FileVisualizationResult>((resolve) => {
        resolveRefresh = resolve;
      })
    );
    const refresh = engine.visualizeAndRender(
      vscode.Uri.file('/file.xml'),
      extensionUri,
      undefined,
      undefined,
      'saveRefresh'
    );
    await new Promise((resolve) => setImmediate(resolve));

    expect(engine.activeVizPaths).toEqual(['/file.xml']);
    resolveRefresh(fileVisualization);
    await refresh;
  });

  it('reschedules panel layout tracking when the panel is reused before setup', async () => {
    jest.useFakeTimers();
    try {
      jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);

      await engine.visualizeDataAndRender({ order: 1 }, extensionUri, options);
      await engine.visualizeDataAndRender({ order: 2 }, extensionUri, options);
      jest.advanceTimersByTime(200);

      expect(host.getPanel().onDidChangeViewState).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('a later file request supersedes an in-flight payload', async () => {
    let resolvePayload!: (value: VisualizeDataOutcome) => void;
    jest
      .spyOn(engine, 'visualizeData')
      .mockReturnValue(new Promise<VisualizeDataOutcome>((resolve) => (resolvePayload = resolve)));
    const payload = engine.visualizeDataAndRender({}, extensionUri, options);
    await new Promise((resolve) => setImmediate(resolve));
    jest.spyOn(engine, 'canVisualize').mockReturnValue(false);
    await engine.visualizeAndRender(vscode.Uri.file('/file.xml'), extensionUri);
    resolvePayload(success);
    expect(await payload).toEqual({ ok: false, code: 'superseded' });
    expect(host.showUnsupported).toHaveBeenCalled();
    expect(host.showContent).not.toHaveBeenCalled();
  });

  it('returns explicit failed, superseded, and disposed file outcomes', async () => {
    jest.spyOn(engine, 'visualize').mockResolvedValueOnce(null);
    await expect(
      engine.visualizeAndRender(vscode.Uri.file('/failed.xml'), extensionUri)
    ).resolves.toBe('failed');

    let resolveSuperseded!: (value: FileVisualizationResult) => void;
    jest
      .spyOn(engine, 'visualize')
      .mockReturnValueOnce(
        new Promise<FileVisualizationResult>((resolve) => (resolveSuperseded = resolve))
      );
    const superseded = engine.visualizeAndRender(vscode.Uri.file('/file.xml'), extensionUri);
    await new Promise((resolve) => setImmediate(resolve));
    jest.spyOn(engine, 'canVisualize').mockReturnValueOnce(false);
    await engine.visualizeAndRender(vscode.Uri.file('/other.xml'), extensionUri);
    resolveSuperseded(fileVisualization);
    await expect(superseded).resolves.toBe('superseded');

    let resolveDisposed!: (value: FileVisualizationResult) => void;
    jest
      .spyOn(engine, 'visualize')
      .mockReturnValueOnce(
        new Promise<FileVisualizationResult>((resolve) => (resolveDisposed = resolve))
      );
    const disposed = engine.visualizeAndRender(vscode.Uri.file('/file.xml'), extensionUri);
    await new Promise((resolve) => setImmediate(resolve));
    host.emitDispose();
    resolveDisposed(fileVisualization);
    await expect(disposed).resolves.toBe('disposed');
  });

  it('registers disposal cleanup for an existing panel before an early unsupported paint', async () => {
    (WebviewHost.fromExisting as jest.Mock).mockReturnValue(host);
    jest.spyOn(engine, 'canVisualize').mockReturnValue(false);

    await expect(
      engine.visualizeAndRender(
        vscode.Uri.file('/unsupported.txt'),
        extensionUri,
        undefined,
        host.getPanel() as any
      )
    ).resolves.toBe('success');
    expect(host.getPanel().onDidDispose).toHaveBeenCalledTimes(1);
    host.emitDispose();
    expect(engine.activeVizPaths).toEqual([]);
  });

  it('drops missing/stale webview messages and attributes the current data response', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    const result = await engine.visualizeDataAndRender({ nodes: [] }, extensionUri, options);
    if (!result.ok) {
      throw new Error('expected successful payload render');
    }

    await host.emitMessage({ type: 'REQUEST_PLUGIN_DATA' });
    await host.emitMessage({ type: 'REQUEST_PLUGIN_DATA', renderId: 'stale' });
    expect(host.postMessage).not.toHaveBeenCalled();

    await host.emitMessage({ type: 'REQUEST_PLUGIN_DATA', renderId: result.renderId });
    expect(host.postMessage).toHaveBeenCalledWith({
      type: 'PLUGIN_DATA_RESPONSE',
      renderId: result.renderId,
      payload: {
        data: { parsed: true },
        context: { kind: 'payload', pluginId: 'flowintent' },
        fileId: result.renderId,
        revision: 0,
      },
    });
  });

  it('updates mounted payload data without repainting and advances committed revisions', async () => {
    selectToEditEnabled = true;
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    const initial = await engine.visualizeDataAndRender({ nodes: [] }, extensionUri, options);
    if (!initial.ok) {
      throw new Error('expected successful payload render');
    }
    host.postMessage.mockClear();
    jest.spyOn(engine, 'parseAndValidateData').mockResolvedValue({
      result: {
        plugin,
        data: { parsed: 'updated' },
        source: { kind: 'payload', pluginId: 'flowintent' },
        selectableNodes: [{ id: 'node-1', type: 'node', apiName: 'Start' }],
      },
      error: null,
    });

    await expect(
      engine.updateVisualizerData(
        { version: 1 },
        {
          renderId: initial.renderId,
          updateToken: initial.updateToken,
        }
      )
    ).resolves.toEqual({ ok: true, renderId: initial.renderId, revision: 1 });

    expect(host.showContent).toHaveBeenCalledTimes(1);
    expect(host.postMessage).toHaveBeenCalledWith({
      type: 'PLUGIN_DATA_UPDATE',
      renderId: initial.renderId,
      payload: {
        data: { parsed: 'updated' },
        context: { kind: 'payload', pluginId: 'flowintent' },
        fileId: `${initial.renderId}@1`,
        revision: 1,
        selectableNodes: [{ id: 'node-1', type: 'node', apiName: 'Start' }],
      },
    });
    const update = host.postMessage.mock.calls.find(
      ([message]) => message.type === 'PLUGIN_DATA_UPDATE'
    )?.[0];
    expect(update?.payload.selectableNodes).toEqual([
      { id: 'node-1', type: 'node', apiName: 'Start' },
    ]);

    host.postMessage.mockClear();
    await host.emitMessage({ type: 'REQUEST_PLUGIN_DATA', renderId: initial.renderId });
    expect(host.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'PLUGIN_DATA_RESPONSE',
        payload: expect.objectContaining({ data: { parsed: 'updated' }, revision: 1 }),
      })
    );
    const response = host.postMessage.mock.calls.find(
      ([message]) => message.type === 'PLUGIN_DATA_RESPONSE'
    )?.[0];
    expect(response?.payload.selectableNodes).toEqual([
      { id: 'node-1', type: 'node', apiName: 'Start' },
    ]);

    host.postMessage.mockClear();
    await expect(
      engine.updateVisualizerData(
        { version: 2 },
        {
          renderId: initial.renderId,
          updateToken: initial.updateToken,
        }
      )
    ).resolves.toEqual({ ok: true, renderId: initial.renderId, revision: 2 });

    const replacement = await engine.visualizeDataAndRender({}, extensionUri, options);
    if (!replacement.ok) {
      throw new Error('expected replacement payload render');
    }
    await expect(
      engine.updateVisualizerData(
        { version: 1 },
        {
          renderId: replacement.renderId,
          updateToken: replacement.updateToken,
        }
      )
    ).resolves.toEqual({ ok: true, renderId: replacement.renderId, revision: 1 });
  });

  it('keeps the mounted data and view when an update fails parsing or delivery', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    const initial = await engine.visualizeDataAndRender({ nodes: [] }, extensionUri, options);
    if (!initial.ok) {
      throw new Error('expected successful payload render');
    }
    jest.spyOn(engine, 'parseAndValidateData').mockResolvedValueOnce({
      result: null,
      error: {
        category: ErrorCategory.Parsing,
        message: 'private update detail',
        context: { phase: 'parsing', sourceKind: 'payload' },
      },
    });
    host.postMessage.mockClear();

    await expect(
      engine.updateVisualizerData(
        {},
        {
          renderId: initial.renderId,
          updateToken: initial.updateToken,
        }
      )
    ).resolves.toEqual({
      ok: false,
      code: 'plugin_error',
      error: { category: ErrorCategory.Parsing, phase: 'parsing' },
    });
    expect(host.showContent).toHaveBeenCalledTimes(1);
    expect(host.postMessage).not.toHaveBeenCalled();

    jest.spyOn(engine, 'parseAndValidateData').mockResolvedValueOnce({
      result: {
        plugin,
        data: { parsed: 'not-delivered' },
        source: { kind: 'payload', pluginId: 'flowintent' },
      },
      error: null,
    });
    host.postMessage.mockResolvedValueOnce(false);
    await expect(
      engine.updateVisualizerData(
        {},
        {
          renderId: initial.renderId,
          updateToken: initial.updateToken,
        }
      )
    ).resolves.toEqual({ ok: false, code: 'delivery_failed' });

    host.postMessage.mockClear();
    host.postMessage.mockResolvedValue(true);
    await host.emitMessage({ type: 'REQUEST_PLUGIN_DATA', renderId: initial.renderId });
    expect(host.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({ data: { parsed: true }, revision: 0 }),
      })
    );

    jest.spyOn(engine, 'parseAndValidateData').mockResolvedValueOnce({
      result: {
        plugin,
        data: { parsed: 'delivered' },
        source: { kind: 'payload', pluginId: 'flowintent' },
      },
      error: null,
    });
    host.postMessage.mockClear();
    await expect(
      engine.updateVisualizerData(
        {},
        {
          renderId: initial.renderId,
          updateToken: initial.updateToken,
        }
      )
    ).resolves.toEqual({ ok: true, renderId: initial.renderId, revision: 1 });
  });

  it('applies latest-started-wins before the update post boundary', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    const initial = await engine.visualizeDataAndRender({}, extensionUri, options);
    if (!initial.ok) {
      throw new Error('expected successful payload render');
    }
    let resolveFirst!: (value: any) => void;
    jest
      .spyOn(engine, 'parseAndValidateData')
      .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
      .mockResolvedValueOnce({
        result: {
          plugin,
          data: { parsed: 'second' },
          source: { kind: 'payload', pluginId: 'flowintent' },
        },
        error: null,
      });

    const first = engine.updateVisualizerData(
      { order: 1 },
      {
        renderId: initial.renderId,
        updateToken: initial.updateToken,
      }
    );
    await new Promise((resolve) => setImmediate(resolve));
    const second = engine.updateVisualizerData(
      { order: 2 },
      {
        renderId: initial.renderId,
        updateToken: initial.updateToken,
      }
    );
    await expect(second).resolves.toEqual({ ok: true, renderId: initial.renderId, revision: 1 });
    resolveFirst({
      result: {
        plugin,
        data: { parsed: 'first' },
        source: { kind: 'payload', pluginId: 'flowintent' },
      },
      error: null,
    });
    await expect(first).resolves.toEqual({ ok: false, code: 'superseded' });
  });

  it('invalidates an in-flight update when a new render starts', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    const initial = await engine.visualizeDataAndRender({}, extensionUri, options);
    if (!initial.ok) {
      throw new Error('expected successful payload render');
    }
    let resolveUpdate!: (value: any) => void;
    jest
      .spyOn(engine, 'parseAndValidateData')
      .mockReturnValue(new Promise((resolve) => (resolveUpdate = resolve)));
    const pending = engine.updateVisualizerData(
      {},
      {
        renderId: initial.renderId,
        updateToken: initial.updateToken,
      }
    );
    await new Promise((resolve) => setImmediate(resolve));

    await engine.visualizeDataAndRender({ newer: true }, extensionUri, options);
    resolveUpdate({
      result: {
        plugin,
        data: { parsed: 'stale update' },
        source: { kind: 'payload', pluginId: 'flowintent' },
      },
      error: null,
    });

    await expect(pending).resolves.toEqual({ ok: false, code: 'superseded' });
  });

  it('reauthenticates an update after asynchronous plugin parsing', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    const initial = await engine.visualizeDataAndRender({}, extensionUri, options);
    if (!initial.ok) {
      throw new Error('expected successful payload render');
    }
    let resolveUpdate!: (value: any) => void;
    jest
      .spyOn(engine, 'parseAndValidateData')
      .mockReturnValue(new Promise((resolve) => (resolveUpdate = resolve)));
    const pending = engine.updateVisualizerData(
      {},
      { renderId: initial.renderId, updateToken: initial.updateToken }
    );
    await new Promise((resolve) => setImmediate(resolve));

    (engine as any).revokeUpdateCapability((engine as any).currentTicket);
    resolveUpdate({
      result: {
        plugin,
        data: { parsed: 'must not be delivered' },
        source: { kind: 'payload', pluginId: 'flowintent' },
      },
      error: null,
    });

    await expect(pending).resolves.toEqual({ ok: false, code: 'unauthorized' });
    expect(host.postMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'PLUGIN_DATA_UPDATE' })
    );
  });

  it('cancels an in-flight update when the panel is disposed', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    const initial = await engine.visualizeDataAndRender({}, extensionUri, options);
    if (!initial.ok) {
      throw new Error('expected successful payload render');
    }
    let resolveUpdate!: (value: any) => void;
    jest
      .spyOn(engine, 'parseAndValidateData')
      .mockReturnValue(new Promise((resolve) => (resolveUpdate = resolve)));
    const pending = engine.updateVisualizerData(
      {},
      {
        renderId: initial.renderId,
        updateToken: initial.updateToken,
      }
    );
    await new Promise((resolve) => setImmediate(resolve));

    host.emitDispose();
    resolveUpdate({
      result: {
        plugin,
        data: { parsed: 'stale update' },
        source: { kind: 'payload', pluginId: 'flowintent' },
      },
      error: null,
    });

    await expect(pending).resolves.toEqual({ ok: false, code: 'cancelled' });
    expect(host.postMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'PLUGIN_DATA_UPDATE' })
    );
  });

  it('rejects stale and unauthorized updates before parsing', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    const initial = await engine.visualizeDataAndRender({}, extensionUri, options);
    if (!initial.ok) {
      throw new Error('expected successful payload render');
    }
    const parse = jest.spyOn(engine, 'parseAndValidateData');

    await expect(
      engine.updateVisualizerData(
        {},
        {
          renderId: 'stale',
          updateToken: initial.updateToken,
        }
      )
    ).resolves.toEqual({ ok: false, code: 'stale_render' });
    await expect(
      engine.updateVisualizerData(
        {},
        {
          renderId: initial.renderId,
          updateToken: 'A'.repeat(43),
        }
      )
    ).resolves.toEqual({ ok: false, code: 'unauthorized' });
    await expect(
      engine.updateVisualizerData(
        {},
        {
          renderId: initial.renderId,
          updateToken: 'malformed',
        }
      )
    ).resolves.toEqual({ ok: false, code: 'unauthorized' });
    expect(parse).not.toHaveBeenCalled();
  });

  it('closes only the current correlated payload error card', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue({
      result: null,
      error: {
        category: ErrorCategory.Validation,
        message: 'bad payload',
        context: { phase: 'validation', sourceKind: 'payload' },
      },
    });
    await engine.visualizeDataAndRender({}, extensionUri, options);
    const renderId = host.setCurrentRenderId.mock.calls[0][0] as string;

    await host.emitMessage({ type: 'CLOSE_VISUALIZER', renderId: 'stale' });
    expect(host.dispose).not.toHaveBeenCalled();
    await host.emitMessage({ type: 'CLOSE_VISUALIZER', renderId });
    expect(host.dispose).toHaveBeenCalledTimes(1);
    expect(engine.activeVizPaths).toEqual([]);
  });

  it('ignores a correlated close message for successful payload content', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    const result = await engine.visualizeDataAndRender({}, extensionUri, options);
    if (!result.ok) {
      throw new Error('expected successful payload render');
    }

    await host.emitMessage({ type: 'CLOSE_VISUALIZER', renderId: result.renderId });

    expect(host.dispose).not.toHaveBeenCalled();
  });

  it('does not let an old payload error card close a newer visualization', async () => {
    const visualizeData = jest.spyOn(engine, 'visualizeData').mockResolvedValueOnce({
      result: null,
      error: {
        category: ErrorCategory.Validation,
        message: 'bad payload',
        context: { phase: 'validation', sourceKind: 'payload' },
      },
    });
    await engine.visualizeDataAndRender({}, extensionUri, options);
    const staleRenderId = host.setCurrentRenderId.mock.calls[0][0] as string;
    visualizeData.mockResolvedValueOnce(success);
    await engine.visualizeDataAndRender({}, extensionUri, options);
    host.dispose.mockClear();

    await host.emitMessage({ type: 'CLOSE_VISUALIZER', renderId: staleRenderId });

    expect(host.dispose).not.toHaveBeenCalled();
  });

  it('replaces the render message handler without retaining active duplicates', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    await engine.visualizeDataAndRender({ order: 1 }, extensionUri, options);
    await engine.visualizeDataAndRender({ order: 2 }, extensionUri, options);

    expect(host.receiveHandlers).toHaveLength(2);
    expect(host.receiveHandlers.filter((entry) => entry.active)).toHaveLength(1);
    expect(host.receiveHandlers[0].dispose).toHaveBeenCalledTimes(1);
  });

  it('shows and emits content-free telemetry for a current payload iframe error only', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    const result = await engine.visualizeDataAndRender({ nodes: [] }, extensionUri, options);
    if (!result.ok) {
      throw new Error('expected successful payload render');
    }

    await host.emitMessage({
      type: 'PLUGIN_ERROR',
      renderId: 'stale',
      payload: { category: ErrorCategory.Rendering, message: 'stale private detail' },
    });
    expect(host.showContent).toHaveBeenCalledTimes(1);

    await host.emitMessage({
      type: 'PLUGIN_ERROR',
      renderId: result.renderId,
      payload: {
        category: ErrorCategory.Rendering,
        message: 'malformed private detail',
        stackTrace: { unexpected: true },
      },
    });
    expect(host.showContent).toHaveBeenCalledTimes(1);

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

  it('emits supersession telemetry only when an automatic file render replaces payload state', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    await engine.visualizeDataAndRender({ nodes: [] }, extensionUri, options);
    jest.spyOn(engine, 'canVisualize').mockReturnValue(false);

    await engine.visualizeAndRender(
      vscode.Uri.file('/file.xml'),
      extensionUri,
      undefined,
      undefined,
      'autoload'
    );

    expect(telemetry.sendEvent).toHaveBeenCalledWith('visualization.data.supersededByAutoload', {
      pluginId: 'flowintent',
      claimedCallerId: 'salesforce.flowjam',
      cause: 'autoload',
    });
  });

  it('does not emit payload supersession telemetry for a file-to-file autoload', async () => {
    jest.spyOn(engine, 'visualize').mockResolvedValue(fileVisualization);

    await engine.visualizeAndRender(vscode.Uri.file('/file.xml'), extensionUri);
    await engine.visualizeAndRender(
      vscode.Uri.file('/file.xml'),
      extensionUri,
      undefined,
      undefined,
      'autoload'
    );

    expect(telemetry.sendEvent).not.toHaveBeenCalledWith(
      'visualization.data.supersededByAutoload',
      expect.anything()
    );
  });

  it('rejects new render work immediately after disposal', async () => {
    const visualizeData = jest.spyOn(engine, 'visualizeData');
    const visualize = jest.spyOn(engine, 'visualize');
    engine.dispose();
    jest.clearAllMocks();

    await expect(
      engine.visualizeDataAndRender({ nodes: [] }, extensionUri, options)
    ).resolves.toEqual({ ok: false, code: 'cancelled' });
    await engine.visualizeAndRender(vscode.Uri.file('/file.xml'), extensionUri);

    expect(visualizeData).not.toHaveBeenCalled();
    expect(visualize).not.toHaveBeenCalled();
    expect(WebviewHost.createOrShow).not.toHaveBeenCalled();
    expect(manager.isSupportedFileForVisualization).not.toHaveBeenCalled();
  });

  it('ends a live session and disposes the singleton exactly once on deactivation', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    await engine.visualizeDataAndRender({ nodes: [] }, extensionUri, options);

    engine.dispose();
    engine.dispose();

    expect(host.dispose).toHaveBeenCalledTimes(1);
    const ended = telemetry.sendEvent.mock.calls.filter(
      ([name]: [string]) => name === 'session.ended'
    );
    expect(ended).toHaveLength(1);
    expect(ended[0][1]).toMatchObject({ endReason: 'extensionDeactivated' });
  });

  it('treats a panel-close callback before engine disposal as exact-once cleanup', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    await engine.visualizeDataAndRender({ nodes: [] }, extensionUri, options);

    host.emitDispose();
    host.emitDispose();
    engine.dispose();

    const ended = telemetry.sendEvent.mock.calls.filter(
      ([name]: [string]) => name === 'session.ended'
    );
    expect(ended).toHaveLength(1);
    expect(ended[0][1]).toMatchObject({ endReason: 'panelClosed' });
    expect(host.dispose).not.toHaveBeenCalled();
  });
});
