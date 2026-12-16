/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import type {
  DecorationOutcome,
  FileVisualizationResult,
} from '@salesforce/metadata-visualizer-core';
import { ErrorCategory } from '@salesforce/metadata-core-sdk';
import { VSCodeVisualizationEngine, type RenderCause } from '../VSCodeVisualizationEngine';
import { WebviewHost } from '../webview/WebviewHost';

jest.mock('@salesforce/metadata-plugins', () => ({ getAllVisualizers: jest.fn(() => []) }));
jest.mock('../webview/WebviewHost');
(vscode.window as any).tabGroups = { all: [] };

function createMockHost() {
  const receiveHandlers: Array<(message: any) => Promise<void> | void> = [];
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
  return {
    showLoading: jest.fn(),
    showContent: jest.fn(),
    showUnsupported: jest.fn(),
    showUnsavedChanges: jest.fn(),
    setHeaderTitle: jest.fn(),
    setCurrentRenderId: jest.fn(),
    onDidReceiveMessage: jest.fn((handler) => {
      receiveHandlers.push(handler);
      return {
        dispose: jest.fn(() => receiveHandlers.splice(receiveHandlers.indexOf(handler), 1)),
      };
    }),
    postMessage: jest.fn().mockResolvedValue(true),
    emitMessage: async (message: any) => {
      for (const handler of [...receiveHandlers]) {
        await handler(message);
      }
    },
    emitDispose: () => disposeHandler?.(),
    dispose: jest.fn(() => disposeHandler?.()),
    getPanel: jest.fn(() => panel),
  };
}

describe('VSCodeVisualizationEngine Decorated renders', () => {
  const extensionUri = vscode.Uri.file('/ext');
  const documentUri = vscode.Uri.file('/flows/Route_Support_Case.flow-meta.xml');
  const filePath = documentUri.fsPath;
  const rawDecoration = { elements: [{ name: 'Decision', note: 'secret note' }] };
  const appliedDecoration = { highlighted: ['secret-element'] };
  const options = {
    pluginId: 'flow',
    decoration: rawDecoration,
    claimedCallerId: 'salesforce.caller',
  };
  const updateTokenPattern = /^[A-Za-z0-9_-]{43}$/;
  const filePlugin: any = {
    metadata: { id: 'flow', name: 'Flow', author: 'Test', filePatterns: ['.flow-meta.xml'] },
    parser: { parse: jest.fn() },
    canHandle: jest.fn(() => true),
  };
  const fileVisualization: FileVisualizationResult = {
    plugin: filePlugin,
    data: { parsed: true },
    source: { kind: 'file', filePath },
    rendered: { html: '<html>file viz</html>' },
  };

  let engine: VSCodeVisualizationEngine;
  let host: ReturnType<typeof createMockHost>;
  let manager: any;
  let logger: any;
  let telemetry: any;

  /** Model the framework contract: a Decoration outcome only when one was supplied. */
  const frameworkDecorationOutcome = (outcome: DecorationOutcome) =>
    jest
      .spyOn(engine, 'visualize')
      .mockImplementation(async (_filePath, _renderId, visualizeOptions) =>
        visualizeOptions?.decoration === undefined
          ? fileVisualization
          : { ...fileVisualization, decoration: outcome }
      );

  const currentRenderId = (): string => host.setCurrentRenderId.mock.calls.at(-1)?.[0];

  const renderApplied = async () => {
    const result = await engine.visualizeDecoratedAndRender(documentUri, extensionUri, options);
    if (!result.ok) {
      throw new Error(`Decorated render failed: ${result.code}`);
    }
    return result;
  };

  const requestPluginData = async (): Promise<any> => {
    const renderId = currentRenderId();
    host.postMessage.mockClear();
    await host.emitMessage({ type: 'REQUEST_PLUGIN_DATA', renderId });
    const response = host.postMessage.mock.calls.find(
      ([message]) => message.type === 'PLUGIN_DATA_RESPONSE'
    );
    return response?.[0].payload;
  };

  const everythingLoggedOrSent = (): string =>
    JSON.stringify([
      telemetry.sendEvent.mock.calls,
      telemetry.sendException.mock.calls,
      Object.values(logger).map((fn: any) => fn.mock?.calls),
    ]);

  beforeEach(() => {
    jest.clearAllMocks();
    (vscode.workspace as any).textDocuments = [];
    (vscode.workspace.getConfiguration as jest.Mock).mockImplementation(() => ({
      get: jest.fn((_: string, defaultValue?: unknown) => defaultValue),
    }));
    host = createMockHost();
    let currentPanel: ReturnType<typeof createMockHost> | undefined;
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
      getVisualizerPluginById: jest.fn(() => undefined),
      findVisualizerPluginForFile: jest.fn(() => filePlugin),
      isSupportedFileForVisualization: jest.fn(() => true),
    };
    engine = new VSCodeVisualizationEngine(context, manager);
  });

  it('sends the applied Decoration to the plugin UI with the file data', async () => {
    const visualize = frameworkDecorationOutcome({
      status: 'applied',
      decoration: appliedDecoration,
    });

    const result = await engine.visualizeDecoratedAndRender(documentUri, extensionUri, options);

    expect(result).toEqual({
      ok: true,
      renderId: currentRenderId(),
      updateToken: expect.stringMatching(updateTokenPattern),
    });

    expect(visualize).toHaveBeenCalledWith(filePath, currentRenderId(), {
      decoration: rawDecoration,
    });
    expect(host.showContent).toHaveBeenCalledTimes(1);
    expect(await requestPluginData()).toEqual({
      data: { parsed: true },
      context: { kind: 'file', filePath, fileName: 'Route_Support_Case.flow-meta.xml' },
      fileId: currentRenderId(),
      revision: 0,
      selectableNodes: undefined,
      decoration: appliedDecoration,
    });
    expect(telemetry.sendEvent).toHaveBeenCalledWith('visualization.decoration.applied', {
      pluginId: 'flow',
      claimedCallerId: 'salesforce.caller',
    });
    expect(everythingLoggedOrSent()).not.toMatch(/secret/);
  });

  it.each([
    ['unsupported', 'decoration_unsupported'],
    ['rejected', 'decoration_rejected'],
  ] as const)(
    'paints the file without the Decoration when the plugin outcome is %s',
    async (status, code) => {
      frameworkDecorationOutcome({ status });

      await expect(
        engine.visualizeDecoratedAndRender(documentUri, extensionUri, options)
      ).resolves.toEqual({ ok: false, code });

      expect(host.showContent).toHaveBeenCalledTimes(1);
      expect(host.showContent.mock.calls[0][0]).toContain('file viz');
      const payload = await requestPluginData();
      expect(payload.data).toEqual({ parsed: true });
      expect(payload).not.toHaveProperty('decoration');
      expect(telemetry.sendEvent).toHaveBeenCalledWith('visualization.decoration.rejected', {
        pluginId: 'flow',
        claimedCallerId: 'salesforce.caller',
        reason: code,
      });
      expect(everythingLoggedOrSent()).not.toMatch(/secret/);
    }
  );

  it.each<RenderCause>(['manual', 'saveRefresh', 'textChangeRefresh', 'autoload'])(
    'drops the Decoration on the next %s render',
    async (cause) => {
      const visualize = frameworkDecorationOutcome({
        status: 'applied',
        decoration: appliedDecoration,
      });
      await engine.visualizeDecoratedAndRender(documentUri, extensionUri, options);

      await expect(
        engine.visualizeAndRender(documentUri, extensionUri, undefined, undefined, cause)
      ).resolves.toBe('success');

      expect(visualize).toHaveBeenLastCalledWith(filePath, currentRenderId());
      expect(await requestPluginData()).not.toHaveProperty('decoration');
    }
  );

  it('drops the Decoration when the user retries after an error', async () => {
    const visualize = frameworkDecorationOutcome({
      status: 'applied',
      decoration: appliedDecoration,
    });
    await engine.visualizeDecoratedAndRender(documentUri, extensionUri, options);
    const decoratedRenderId = currentRenderId();
    await host.emitMessage({
      type: 'PLUGIN_ERROR',
      renderId: decoratedRenderId,
      payload: { category: ErrorCategory.Rendering, message: 'iframe crashed' },
    });

    await host.emitMessage({ type: 'RETRY_VISUALIZATION', renderId: decoratedRenderId });

    expect(currentRenderId()).not.toBe(decoratedRenderId);
    expect(visualize).toHaveBeenLastCalledWith(filePath, currentRenderId());
    expect(await requestPluginData()).not.toHaveProperty('decoration');
  });

  describe('when the file watcher reports a change', () => {
    const readFile = vscode.workspace.fs.readFile as jest.Mock;
    const onDisk = (text: string) => readFile.mockResolvedValue(Buffer.from(text));
    const reportFileChange = async () => {
      const watcher = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results.at(
        -1
      )?.value;
      watcher.onDidChange.mock.calls.at(-1)[0](documentUri);
      await jest.advanceTimersByTimeAsync(150);
      await new Promise((resolve) => setImmediate(resolve));
    };

    beforeEach(() => {
      jest.useFakeTimers({ doNotFake: ['setImmediate'] });
      (vscode.workspace as unknown as { asRelativePath: jest.Mock }).asRelativePath = jest.fn(
        (uri: vscode.Uri) => uri.fsPath
      );
    });

    afterEach(() => {
      jest.useRealTimers();
      readFile.mockReset();
    });

    it('keeps the Decoration when the file still holds the text it drew', async () => {
      const visualize = frameworkDecorationOutcome({
        status: 'applied',
        decoration: appliedDecoration,
      });
      onDisk('<Flow/>');
      const { renderId } = await renderApplied();

      await reportFileChange();

      expect(visualize).toHaveBeenCalledTimes(1);
      expect(currentRenderId()).toBe(renderId);
      expect(await requestPluginData()).toMatchObject({ decoration: appliedDecoration });
    });

    it('redraws without the Decoration when the file text changed', async () => {
      const visualize = frameworkDecorationOutcome({
        status: 'applied',
        decoration: appliedDecoration,
      });
      onDisk('<Flow/>');
      await renderApplied();
      onDisk('<Flow>edited</Flow>');

      await reportFileChange();

      expect(visualize).toHaveBeenCalledTimes(2);
      expect(visualize).toHaveBeenLastCalledWith(filePath, currentRenderId());
      expect(await requestPluginData()).not.toHaveProperty('decoration');
    });

    it('knows the text only of the current render of that file', async () => {
      frameworkDecorationOutcome({ status: 'applied', decoration: appliedDecoration });
      onDisk('<Flow/>');
      await renderApplied();

      await expect(engine.isParsedText(filePath, '<Flow/>')).resolves.toBe(true);
      await expect(engine.isParsedText(filePath, '<Flow>edited</Flow>')).resolves.toBe(false);
      await expect(engine.isParsedText('/flows/Other.flow-meta.xml', '<Flow/>')).resolves.toBe(
        false
      );

      (vscode.workspace as any).textDocuments = [{ fileName: filePath, isDirty: true }];
      await engine.visualizeAndRender(documentUri, extensionUri);

      expect(host.showUnsavedChanges).toHaveBeenCalledTimes(1);
      await expect(engine.isParsedText(filePath, '<Flow/>')).resolves.toBe(false);
    });

    it('keeps the Decoration when the watcher reports a write before the render reads the file', async () => {
      const visualize = frameworkDecorationOutcome({
        status: 'applied',
        decoration: appliedDecoration,
      });
      onDisk('<Flow/>');
      await engine.visualizeAndRender(documentUri, extensionUri);
      onDisk('<Flow>written</Flow>');
      let readStarted!: () => void;
      let releaseRead!: () => void;
      const readRequested = new Promise<void>((resolve) => (readStarted = resolve));
      const readReleased = new Promise<void>((resolve) => (releaseRead = resolve));
      readFile.mockImplementationOnce(async () => {
        readStarted();
        await readReleased;
        return Buffer.from('<Flow>written</Flow>');
      });

      const rendering = engine.visualizeDecoratedAndRender(documentUri, extensionUri, options);
      await readRequested;
      await reportFileChange();
      releaseRead();

      await expect(rendering).resolves.toMatchObject({ ok: true });
      await new Promise((resolve) => setImmediate(resolve));
      expect(visualize).toHaveBeenCalledTimes(2);
      expect(await requestPluginData()).toMatchObject({ decoration: appliedDecoration });
    });

    it('redraws when the file goes back to the drawn text after a refresh failed', async () => {
      const visualize = frameworkDecorationOutcome({
        status: 'applied',
        decoration: appliedDecoration,
      });
      onDisk('<Flow/>');
      await renderApplied();
      visualize.mockResolvedValueOnce(null);
      onDisk('<Flow broken');
      await reportFileChange();

      onDisk('<Flow/>');
      await reportFileChange();

      expect(visualize).toHaveBeenCalledTimes(3);
      expect(await requestPluginData()).toMatchObject({ data: { parsed: true } });
    });
  });

  it('reports the unsupported template as file_not_supported, while a plain render still succeeds', async () => {
    const visualize = jest.spyOn(engine, 'visualize');
    jest.spyOn(engine, 'canVisualize').mockReturnValue(false);

    await expect(
      engine.visualizeDecoratedAndRender(documentUri, extensionUri, options)
    ).resolves.toEqual({ ok: false, code: 'file_not_supported' });
    await expect(engine.visualizeAndRender(documentUri, extensionUri)).resolves.toBe('success');

    expect(host.showUnsupported).toHaveBeenCalledTimes(2);
    expect(visualize).not.toHaveBeenCalled();
  });

  it.each([
    [
      'no plugin renders the file',
      'flow',
      () => manager.findVisualizerPluginForFile.mockReturnValue(undefined),
    ],
    ['another plugin renders the file', 'schema', () => undefined],
    ['the named plugin is payload-only, so it renders no file', 'flowintent', () => undefined],
    [
      'the file does not exist',
      'flow',
      () => (vscode.workspace.fs.stat as jest.Mock).mockRejectedValueOnce(new Error('missing')),
    ],
  ])(
    'refuses with file_not_supported before any render when %s',
    async (_condition, pluginId, arrange) => {
      const visualize = frameworkDecorationOutcome({
        status: 'applied',
        decoration: appliedDecoration,
      });
      const earlier = await renderApplied();
      telemetry.sendEvent.mockClear();
      arrange();

      await expect(
        engine.visualizeDecoratedAndRender(documentUri, extensionUri, { ...options, pluginId })
      ).resolves.toEqual({ ok: false, code: 'file_not_supported' });

      expect(visualize).toHaveBeenCalledTimes(1);
      expect(WebviewHost.createOrShow).toHaveBeenCalledTimes(1);
      expect(host.showUnsupported).not.toHaveBeenCalled();
      expect(engine.authorizePayloadUpdate(earlier.renderId, earlier.updateToken)).toEqual({
        ok: false,
        code: 'update_unsupported',
      });
      expect(telemetry.sendEvent).toHaveBeenCalledWith('visualization.decoration.rejected', {
        claimedCallerId: 'salesforce.caller',
        reason: 'file_not_supported',
      });
    }
  );

  it('refuses an update to a decorated render with update_unsupported, after the render id and token checks', async () => {
    frameworkDecorationOutcome({ status: 'applied', decoration: appliedDecoration });
    const result = await renderApplied();
    host.postMessage.mockClear();

    await expect(engine.updateVisualizerData({ parsed: false }, result)).resolves.toEqual({
      ok: false,
      code: 'update_unsupported',
    });
    expect(engine.authorizePayloadUpdate(result.renderId, 'A'.repeat(43))).toEqual({
      ok: false,
      code: 'unauthorized',
    });
    expect(engine.authorizePayloadUpdate('another-render', result.updateToken)).toEqual({
      ok: false,
      code: 'stale_render',
    });
    expect(host.postMessage).not.toHaveBeenCalled();
    expect(await requestPluginData()).toMatchObject({ decoration: appliedDecoration });
  });

  it('refuses an update to a plain file render as unauthorized: it has no token', async () => {
    jest.spyOn(engine, 'visualize').mockResolvedValue(fileVisualization);
    await engine.visualizeAndRender(documentUri, extensionUri);

    expect(engine.authorizePayloadUpdate(currentRenderId(), 'A'.repeat(43))).toEqual({
      ok: false,
      code: 'unauthorized',
    });
  });

  it('reports the unsaved-changes template as unsaved_changes, while a plain render still succeeds', async () => {
    const visualize = jest.spyOn(engine, 'visualize');
    (vscode.workspace as any).textDocuments = [{ fileName: filePath, isDirty: true }];

    await expect(
      engine.visualizeDecoratedAndRender(documentUri, extensionUri, options)
    ).resolves.toEqual({ ok: false, code: 'unsaved_changes' });
    await expect(engine.visualizeAndRender(documentUri, extensionUri)).resolves.toBe('success');

    expect(host.showUnsavedChanges).toHaveBeenCalledTimes(2);
    expect(visualize).not.toHaveBeenCalled();
  });

  it('reports plugin_error and shows the error panel when the plugin throws while the view is drawn', async () => {
    const throwingPlugin = {
      ...filePlugin,
      parser: {
        ...filePlugin.parser,
        getVizDependentFilePaths: jest.fn().mockRejectedValue(new Error('secret failure')),
      },
    };
    jest.spyOn(engine, 'visualize').mockResolvedValue({
      ...fileVisualization,
      plugin: throwingPlugin,
      decoration: { status: 'applied', decoration: appliedDecoration },
    });

    await expect(
      engine.visualizeDecoratedAndRender(documentUri, extensionUri, options)
    ).resolves.toEqual({ ok: false, code: 'plugin_error' });

    expect(host.showContent).toHaveBeenCalledTimes(1);
    expect(host.showContent.mock.calls[0][0]).toContain('Unable to display the visualization.');
    expect(await requestPluginData()).toBeUndefined();
    expect(telemetry.sendEvent).toHaveBeenCalledWith('visualization.decoration.rejected', {
      claimedCallerId: 'salesforce.caller',
      reason: 'plugin_error',
    });
    expect(everythingLoggedOrSent()).not.toMatch(/secret/);
  });

  it('opens no text editor', async () => {
    const showTextDocument = jest.fn();
    (vscode.window as any).showTextDocument = showTextDocument;
    frameworkDecorationOutcome({ status: 'applied', decoration: appliedDecoration });

    await engine.visualizeDecoratedAndRender(documentUri, extensionUri, options);

    expect(showTextDocument).not.toHaveBeenCalled();
  });

  it('reports a failed, superseded or disposed render by code only', async () => {
    const visualize = jest.spyOn(engine, 'visualize').mockResolvedValueOnce(null);
    await expect(
      engine.visualizeDecoratedAndRender(documentUri, extensionUri, options)
    ).resolves.toEqual({ ok: false, code: 'plugin_error' });

    let resolveSuperseded!: (value: FileVisualizationResult) => void;
    visualize.mockReturnValueOnce(new Promise((resolve) => (resolveSuperseded = resolve)));
    const superseded = engine.visualizeDecoratedAndRender(documentUri, extensionUri, options);
    await new Promise((resolve) => setImmediate(resolve));
    visualize.mockResolvedValueOnce(fileVisualization);
    await engine.visualizeAndRender(documentUri, extensionUri);
    resolveSuperseded(fileVisualization);
    await expect(superseded).resolves.toEqual({ ok: false, code: 'superseded' });

    let resolveDisposed!: (value: FileVisualizationResult) => void;
    visualize.mockReturnValueOnce(new Promise((resolve) => (resolveDisposed = resolve)));
    const disposed = engine.visualizeDecoratedAndRender(documentUri, extensionUri, options);
    await new Promise((resolve) => setImmediate(resolve));
    host.emitDispose();
    resolveDisposed(fileVisualization);
    await expect(disposed).resolves.toEqual({ ok: false, code: 'cancelled' });
  });
});
