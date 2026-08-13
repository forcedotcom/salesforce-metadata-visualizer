/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import type {
  VisualizationResult,
  VisualizeDataOutcome,
} from '@salesforce/metadata-visualizer-core';
import { ErrorCategory } from '@salesforce/metadata-core-sdk';
import { VSCodeVisualizationEngine } from '../VSCodeVisualizationEngine';
import { WebviewHost } from '../webview/WebviewHost';

jest.mock('@salesforce/metadata-plugins', () => ({ getAllVisualizers: jest.fn(() => []) }));
jest.mock('../webview/WebviewHost');
(vscode.window as any).tabGroups = { all: [] };

function createMockHost() {
  const panel = {
    webview: { asWebviewUri: jest.fn((uri: any) => uri), postMessage: jest.fn() },
    onDidDispose: jest.fn(),
  };
  return {
    showLoading: jest.fn(),
    showContent: jest.fn(),
    showUnsupported: jest.fn(),
    showUnsavedChanges: jest.fn(),
    setCurrentFile: jest.fn(),
    onDidReceiveMessage: jest.fn(() => ({ dispose: jest.fn() })),
    getPanel: jest.fn(() => panel),
  };
}

describe('VSCodeVisualizationEngine payload generations', () => {
  let engine: VSCodeVisualizationEngine;
  let host: ReturnType<typeof createMockHost>;
  const extensionUri = vscode.Uri.file('/ext');
  const options = { pluginId: 'flowintent', callerId: 'salesforce.flowjam' };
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
  const visualization: VisualizationResult = {
    plugin,
    data: { parsed: true },
    filePath: '',
    rendered: { html: '<html>viz</html>' },
  };
  const success: VisualizeDataOutcome = { result: visualization, error: null };

  beforeEach(() => {
    jest.clearAllMocks();
    host = createMockHost();
    (WebviewHost.createOrShow as jest.Mock).mockReturnValue(host);
    plugin.getMetadataPluginInfo.mockReturnValue(plugin.metadata);
    const logger: any = {
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      success: jest.fn(),
      debug: jest.fn(),
      createChild: jest.fn().mockReturnThis(),
    };
    const telemetry: any = {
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
    const manager: any = {
      getVisualizerPluginById: jest.fn(() => plugin),
      findVisualizerPluginForFile: jest.fn(),
      isSupportedFileForVisualization: jest.fn(),
    };
    engine = new VSCodeVisualizationEngine(context, manager);
  });

  it('returns a render id, sets a source-aware header, and paints once', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(success);
    const result = await engine.visualizeDataAndRender({ nodes: [] }, extensionUri, options);
    expect(result.ok).toBe(true);
    expect(host.setCurrentFile).toHaveBeenCalledWith('Flow Intent');
    expect(host.showContent).toHaveBeenCalledTimes(1);
    expect(engine.activeVizPaths).toEqual([]);
  });

  it('returns a sanitized plugin failure without painting an error panel', async () => {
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
    expect(host.showContent).not.toHaveBeenCalled();
    expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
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
});
