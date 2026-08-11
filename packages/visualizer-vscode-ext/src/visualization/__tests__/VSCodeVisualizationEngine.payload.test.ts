/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import type { VisualizationResult } from '@salesforce/metadata-visualizer-core';
import { VSCodeVisualizationEngine } from '../VSCodeVisualizationEngine';
import { WebviewHost } from '../webview/WebviewHost';

// The framework (resolved to source in this jest project) statically imports
// @salesforce/metadata-plugins, whose built ESM can't be parsed under useESM:false.
// This test drives the engine with a stubbed visualizeData, so a bare mock suffices.
jest.mock('@salesforce/metadata-plugins', () => ({ getAllVisualizers: jest.fn(() => []) }));

// Mock the singleton WebviewHost so createOrShow returns a controllable host.
jest.mock('../webview/WebviewHost');

// Add vscode mock properties the engine/WebviewHost path touches.
(vscode.window as any).tabGroups = { all: [] };

function createMockHost() {
  const panel = {
    webview: {
      html: '',
      asWebviewUri: jest.fn((uri: any) => uri),
      postMessage: jest.fn().mockResolvedValue(true),
      onDidReceiveMessage: jest.fn(() => ({ dispose: jest.fn() })),
    },
    onDidDispose: jest.fn(),
  };
  return {
    showLoading: jest.fn(),
    showContent: jest.fn(),
    showUnsupported: jest.fn(),
    setCurrentFile: jest.fn(),
    onDidReceiveMessage: jest.fn(() => ({ dispose: jest.fn() })),
    getPanel: jest.fn(() => panel),
  };
}

describe('VSCodeVisualizationEngine — in-memory payload path', () => {
  let engine: VSCodeVisualizationEngine;
  let mockHost: ReturnType<typeof createMockHost>;
  const extensionUri = vscode.Uri.file('/ext');
  const rawPayload = { kind: 'intent', nodes: [] };

  const mockResult: VisualizationResult = {
    plugin: {
      metadata: { id: 'flowintent', name: 'Flow Intent', author: 'Test', filePatterns: [] },
      getMetadataPluginInfo: jest.fn().mockReturnValue({
        id: 'flowintent',
        name: 'Flow Intent',
        author: 'Test',
        filePatterns: [],
      }),
      parser: { parse: jest.fn(), parseContent: jest.fn() },
      canHandle: jest.fn().mockReturnValue(false),
    } as any,
    data: { parsed: true },
    validation: undefined,
    filePath: '',
    rendered: { html: '<html>viz</html>' },
  };

  const mockLogger: any = {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    success: jest.fn(),
    debug: jest.fn(),
    createChild: jest.fn().mockReturnThis(),
  };

  const mockTelemetry: any = {
    sendEvent: jest.fn(),
    sendException: jest.fn(),
    createChild: jest.fn().mockReturnThis(),
    startSpan: jest
      .fn()
      .mockReturnValue({ setAttribute: jest.fn(), recordError: jest.fn(), end: jest.fn() }),
    withSpan: jest.fn().mockImplementation(async (_n: string, fn: any) => fn()),
    isTelemetryEnabled: jest.fn().mockReturnValue(true),
    dispose: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockHost = createMockHost();
    (WebviewHost.createOrShow as jest.Mock).mockReturnValue(mockHost);

    const mockContext: any = {
      fileSystem: {
        exists: jest.fn().mockResolvedValue(false), // no react build dir → processReactAppHtml no-ops
        join: jest.fn((...s: string[]) => s.join('/')),
        basename: jest.fn((p: string) => p),
        extname: jest.fn(() => ''),
        normalizePath: jest.fn((p: string) => p),
      },
      logger: mockLogger,
      telemetry: mockTelemetry,
      reactBuildsBasePath: '/react',
    };
    const mockPluginManager: any = {
      getVisualizerPluginById: jest.fn(),
      findVisualizerPluginForFile: jest.fn().mockReturnValue(undefined),
    };

    engine = new VSCodeVisualizationEngine(mockContext, mockPluginManager);
  });

  it('reuses the singleton panel with an empty file path, shows loading, and renders', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(mockResult);

    await engine.visualizeDataAndRender(rawPayload, extensionUri, { pluginId: 'flowintent' });

    // Singleton reuse keyed off empty file path (not a real file).
    expect(WebviewHost.createOrShow).toHaveBeenCalledWith(
      extensionUri,
      '',
      expect.anything(),
      expect.anything()
    );
    expect(mockHost.showLoading).toHaveBeenCalled();
    expect(engine.visualizeData).toHaveBeenCalledWith(rawPayload, 'flowintent');
    expect(mockHost.showContent).toHaveBeenCalled();
  });

  it('sets isShowingPayloadPreview true only AFTER a successful render', async () => {
    let resolveViz!: (r: VisualizationResult) => void;
    jest.spyOn(engine, 'visualizeData').mockReturnValue(
      new Promise<VisualizationResult>((res) => {
        resolveViz = res;
      })
    );

    const promise = engine.visualizeDataAndRender(rawPayload, extensionUri, {
      pluginId: 'flowintent',
    });

    // Mid-flight (before visualizeData resolves) the flag must still be false.
    expect(engine.isShowingPayloadPreview).toBe(false);

    resolveViz(mockResult);
    await promise;

    expect(engine.isShowingPayloadPreview).toBe(true);
  });

  it('does not enter payload-preview mode and reports the error when rendering fails', async () => {
    jest.spyOn(engine, 'visualizeData').mockRejectedValue(new Error('boom'));
    const reportError = jest.spyOn(engine.getErrorManager(), 'reportError');

    await engine.visualizeDataAndRender(rawPayload, extensionUri, { pluginId: 'flowintent' });

    // Failure must not enter payload-preview mode, and the error is routed to the
    // ErrorManager (which repaints the panel via the error template — so a
    // showContent for the error view is expected and not asserted against here).
    expect(engine.isShowingPayloadPreview).toBe(false);
    expect(reportError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'boom', pluginId: 'flowintent' })
    );
  });

  it('does not populate activeVizPaths for a payload preview (empty file path)', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(mockResult);

    await engine.visualizeDataAndRender(rawPayload, extensionUri, { pluginId: 'flowintent' });

    expect(engine.activeVizPaths).toEqual([]);
  });

  it('a subsequent file render clears the payload-preview flag', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(mockResult);
    await engine.visualizeDataAndRender(rawPayload, extensionUri, { pluginId: 'flowintent' });
    expect(engine.isShowingPayloadPreview).toBe(true);

    // A file-driven render sets the flag false at the very top of the method.
    // Drive canVisualize→false so visualizeAndRender short-circuits at the
    // unsupported-file branch right after the reset — we only assert the reset.
    jest.spyOn(engine, 'canVisualize').mockReturnValue(false);
    await engine.visualizeAndRender(vscode.Uri.file('/some/file.xml'), extensionUri);

    expect(engine.isShowingPayloadPreview).toBe(false);
  });
});
