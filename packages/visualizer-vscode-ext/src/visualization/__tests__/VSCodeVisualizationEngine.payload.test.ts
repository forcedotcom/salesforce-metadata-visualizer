/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import type { VisualizationResult } from '@salesforce/metadata-visualizer-core';
import {
  ErrorCategory,
  WebviewMessageType,
  type VisualizeOutcome,
} from '@salesforce/metadata-core-sdk';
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
    postMessage: jest.fn().mockResolvedValue(true),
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
    target: { kind: 'payload', pluginId: 'flowintent', raw: rawPayload },
    rendered: { html: '<html>viz</html>' },
  };

  const mockOutcome: VisualizeOutcome<VisualizationResult> = {
    result: mockResult,
    error: null,
  };

  // Distinct `data` from mockResult so mega-(a)'s test can tell which render's
  // context actually won, rather than passing vacuously because both are equal.
  const distinctFileResult: VisualizationResult = {
    ...mockResult,
    data: { parsed: 'FILE' },
    target: { kind: 'file', filePath: '/some/file.xml' },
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
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(mockOutcome);

    const result = await engine.visualizeDataAndRender(rawPayload, extensionUri, {
      pluginId: 'flowintent',
    });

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
    // decision #4 / mega-(g): callers get a structured success signal, not void.
    expect(result).toEqual({ status: 'ok' });
  });

  it('sets isShowingPayloadPreview true only AFTER a successful render', async () => {
    let resolveViz!: (r: VisualizeOutcome<VisualizationResult>) => void;
    jest.spyOn(engine, 'visualizeData').mockReturnValue(
      new Promise<VisualizeOutcome<VisualizationResult>>((res) => {
        resolveViz = res;
      })
    );

    const promise = engine.visualizeDataAndRender(rawPayload, extensionUri, {
      pluginId: 'flowintent',
    });

    // Mid-flight (before visualizeData resolves) the flag must still be false.
    expect(engine.isShowingPayloadPreview).toBe(false);

    resolveViz(mockOutcome);
    await promise;

    expect(engine.isShowingPayloadPreview).toBe(true);
  });

  it('does not enter payload-preview mode and reports the error when rendering fails', async () => {
    const outcomeError = {
      category: ErrorCategory.Runtime,
      message: 'boom',
      pluginId: 'flowintent',
    };
    jest.spyOn(engine, 'visualizeData').mockResolvedValue({
      result: null,
      error: outcomeError,
    });
    const reportError = jest.spyOn(engine.getErrorManager(), 'reportError');

    const result = await engine.visualizeDataAndRender(rawPayload, extensionUri, {
      pluginId: 'flowintent',
    });

    // Failure must not enter payload-preview mode, and the error is routed to the
    // ErrorManager (which repaints the panel via the error template — so a
    // showContent for the error view is expected and not asserted against here).
    expect(engine.isShowingPayloadPreview).toBe(false);
    expect(reportError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'boom', pluginId: 'flowintent' })
    );
    // decision #4 / mega-(g): the caller also gets the error back directly, so it
    // doesn't need its own ErrorManager listener just to know this call failed.
    expect(result).toEqual({ status: 'error', error: outcomeError });
  });

  it('does not populate activeVizPaths for a payload preview (empty file path)', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(mockOutcome);

    await engine.visualizeDataAndRender(rawPayload, extensionUri, { pluginId: 'flowintent' });

    expect(engine.activeVizPaths).toEqual([]);
  });

  it('a subsequent file render clears the payload-preview flag', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(mockOutcome);
    await engine.visualizeDataAndRender(rawPayload, extensionUri, { pluginId: 'flowintent' });
    expect(engine.isShowingPayloadPreview).toBe(true);

    // A file-driven render sets the flag false at the very top of the method.
    // Drive canVisualize→false so visualizeAndRender short-circuits at the
    // unsupported-file branch right after the reset — we only assert the reset.
    jest.spyOn(engine, 'canVisualize').mockReturnValue(false);
    await engine.visualizeAndRender(vscode.Uri.file('/some/file.xml'), extensionUri);

    expect(engine.isShowingPayloadPreview).toBe(false);
  });

  // [6546770] Finding #1 — paint-based preview flag: the flag tracks what the panel
  // last PAINTED, not which render STARTED last. Here a file render short-circuits at
  // the unsupported branch (a file-side paint → flag false), then the in-flight payload
  // resolves and paints the preview LAST — so the preview IS what's on screen and the
  // flag must be true. (The superseded render-token mechanism asserted false here, which
  // itself desynced the flag from the painted panel.)
  it('a payload render that paints last enters preview mode even if a file render started later', async () => {
    // Payload render with a deferred visualizeData (still in flight, not yet painted).
    let resolveViz!: (r: VisualizeOutcome<VisualizationResult>) => void;
    jest.spyOn(engine, 'visualizeData').mockReturnValue(
      new Promise<VisualizeOutcome<VisualizationResult>>((res) => {
        resolveViz = res;
      })
    );
    const payloadPromise = engine.visualizeDataAndRender(rawPayload, extensionUri, {
      pluginId: 'flowintent',
    });

    // A file render runs to completion in between. canVisualize→false short-circuits it
    // at the unsupported branch, which paints a file-side view and clears the flag.
    jest.spyOn(engine, 'canVisualize').mockReturnValue(false);
    await engine.visualizeAndRender(vscode.Uri.file('/some/file.xml'), extensionUri);
    expect(engine.isShowingPayloadPreview).toBe(false);

    // The payload now resolves and paints the preview LAST — it is genuinely what the
    // panel shows, so the guard must be true (paint-order, not start-order).
    resolveViz(mockOutcome);
    await payloadPromise;

    expect(engine.isShowingPayloadPreview).toBe(true);
  });

  // [6546770] Finding #1 — the bug the paint-based flag fixes: a FILE render's disk parse
  // finishes AFTER a payload preview has painted, so the file is painted LAST. The flag
  // must follow the paint (file → false), not the older start token (which left it stuck
  // true, silently suppressing every later save / editor switch until the panel closed).
  it('a file render that paints last leaves preview mode even if a payload painted first', async () => {
    // File render with a deferred visualize() (disk parse still in flight, not yet painted).
    let resolveFileViz!: (r: VisualizationResult | null) => void;
    jest.spyOn(engine, 'visualize').mockReturnValue(
      new Promise<VisualizationResult | null>((res) => {
        resolveFileViz = res;
      })
    );
    jest.spyOn(engine, 'canVisualize').mockReturnValue(true);
    // isDocumentDirty scans open text documents — none here, so the file is "clean" and
    // the render proceeds past the dirty guard to visualize() → displayVisualization.
    (vscode.workspace as any).textDocuments = [];

    // A real (non-empty) file path is what makes displayVisualization paint a file, not a preview.
    const fileResult: VisualizationResult = {
      ...mockResult,
      target: { kind: 'file', filePath: '/some/file.xml' },
    };
    const filePromise = engine.visualizeAndRender(vscode.Uri.file('/some/file.xml'), extensionUri);

    // Meanwhile a payload render completes fully and paints the preview first (flag true).
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(mockOutcome); // mockResult.target.kind === 'payload'
    await engine.visualizeDataAndRender(rawPayload, extensionUri, { pluginId: 'flowintent' });
    expect(engine.isShowingPayloadPreview).toBe(true);

    // The file render's disk parse now resolves and paints the file over the preview LAST.
    // Paint-based semantics: a real filePath was painted → not a preview → flag false.
    resolveFileViz(fileResult);
    await filePromise;

    expect(engine.isShowingPayloadPreview).toBe(false);
  });

  // [6546872] register the engine's onDidDispose callback once per panel, not per render.
  it('registers the panel dispose handler once per panel across multiple renders', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(mockOutcome);

    await engine.visualizeDataAndRender(rawPayload, extensionUri, { pluginId: 'flowintent' });
    await engine.visualizeDataAndRender(rawPayload, extensionUri, { pluginId: 'flowintent' });

    // getPanel() returns the same stable panel object; onDidDispose must be wired once.
    expect(mockHost.getPanel().onDidDispose).toHaveBeenCalledTimes(1);
  });

  // mega-(a): currentPluginDataContext must be written atomically with the paint,
  // not before it — otherwise two interleaved displayVisualization calls can paint
  // in one order but leave the data context reflecting the other.
  it('currentPluginDataContext matches whichever render painted last, not start order (mega-(a))', async () => {
    // Payload render with a deferred visualizeData (in flight, not yet painted).
    let resolveViz!: (r: VisualizeOutcome<VisualizationResult>) => void;
    jest.spyOn(engine, 'visualizeData').mockReturnValue(
      new Promise<VisualizeOutcome<VisualizationResult>>((res) => {
        resolveViz = res;
      })
    );
    const payloadPromise = engine.visualizeDataAndRender(rawPayload, extensionUri, {
      pluginId: 'flowintent',
    });

    // A file render runs to completion first and paints (distinct `data`).
    jest.spyOn(engine, 'canVisualize').mockReturnValue(true);
    jest.spyOn(engine, 'visualize').mockResolvedValue(distinctFileResult);
    (vscode.workspace as any).textDocuments = [];
    await engine.visualizeAndRender(vscode.Uri.file('/some/file.xml'), extensionUri);

    // The payload now resolves and paints LAST.
    resolveViz(mockOutcome);
    await payloadPromise;

    // Ask the panel for plugin data (as a plugin iframe would) — must reflect
    // the payload (the last paint), not the file that painted first.
    const handlerCalls = (mockHost.onDidReceiveMessage as jest.Mock).mock.calls;
    const requestHandler = handlerCalls[handlerCalls.length - 1][0];
    await requestHandler({ type: WebviewMessageType.REQUEST_PLUGIN_DATA });

    expect(mockHost.postMessage).toHaveBeenLastCalledWith({
      type: WebviewMessageType.PLUGIN_DATA_RESPONSE,
      payload: expect.objectContaining({ data: mockResult.data }),
    });
  });

  // [5265139831-d]/mega-(d): the race above only proves paint-order-wins within a
  // single pluginId; a caller can just as easily fire two DIFFERENT pluginIds
  // back-to-back (e.g. two distinct callers, or a caller re-invoking with a new
  // plugin before the first settles). Assert the same guarantee holds across
  // plugins, not just within one.
  it('currentPluginDataContext matches whichever payload render painted last, across different pluginIds', async () => {
    const otherResult: VisualizationResult = {
      ...mockResult,
      data: { parsed: 'OTHER_PLUGIN' },
      target: { kind: 'payload', pluginId: 'schema', raw: rawPayload },
    };
    const otherOutcome: VisualizeOutcome<VisualizationResult> = {
      result: otherResult,
      error: null,
    };

    // First call ('flowintent') starts but is deferred — in flight, not yet painted.
    let resolveFirst!: (r: VisualizeOutcome<VisualizationResult>) => void;
    jest.spyOn(engine, 'visualizeData').mockImplementationOnce(
      () =>
        new Promise<VisualizeOutcome<VisualizationResult>>((res) => {
          resolveFirst = res;
        })
    );
    const firstPromise = engine.visualizeDataAndRender(rawPayload, extensionUri, {
      pluginId: 'flowintent',
    });

    // Second call ('schema') runs to completion and paints first.
    jest.spyOn(engine, 'visualizeData').mockResolvedValueOnce(otherOutcome);
    await engine.visualizeDataAndRender(rawPayload, extensionUri, { pluginId: 'schema' });

    // The first call now resolves and paints LAST.
    resolveFirst(mockOutcome);
    await firstPromise;

    // Ask the panel for plugin data — must reflect the flowintent render (the
    // last paint), not the schema render that painted first.
    const handlerCalls = (mockHost.onDidReceiveMessage as jest.Mock).mock.calls;
    const requestHandler = handlerCalls[handlerCalls.length - 1][0];
    await requestHandler({ type: WebviewMessageType.REQUEST_PLUGIN_DATA });

    expect(mockHost.postMessage).toHaveBeenLastCalledWith({
      type: WebviewMessageType.PLUGIN_DATA_RESPONSE,
      payload: expect.objectContaining({ data: mockResult.data }),
    });
    expect(engine.isShowingPayloadPreview).toBe(true);
  });

  // mega-(i): showErrorPanel bypasses displayVisualization entirely, so it must
  // update the paint flag itself rather than leave it stuck from the prior paint.
  it('flips isShowingPayloadPreview false immediately when an error is reported after a successful payload paint (mega-(i))', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(mockOutcome);
    await engine.visualizeDataAndRender(rawPayload, extensionUri, { pluginId: 'flowintent' });
    expect(engine.isShowingPayloadPreview).toBe(true);

    engine.getErrorManager().reportError({
      category: ErrorCategory.Runtime,
      message: 'late error',
    });

    expect(engine.isShowingPayloadPreview).toBe(false);
  });

  // [3765220575]: retry must branch on currentPreviewPluginId, not
  // isShowingPayloadPreview — retryVisualization only ever runs from the error
  // template's Retry button, i.e. always AFTER showErrorPanel has already
  // flipped isShowingPayloadPreview false, so that flag can never distinguish
  // "retrying a payload" from "retrying a file" at the point retry actually runs.
  it('retry re-invokes visualizeDataAndRender from the cache, never building a file Uri, and never dips isShowingPayloadPreview false mid-retry', async () => {
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(mockOutcome);
    await engine.visualizeDataAndRender(rawPayload, extensionUri, { pluginId: 'flowintent' });
    expect(engine.isShowingPayloadPreview).toBe(true);

    // visualizeAndRender is the file-Uri path retryVisualization must NOT take.
    const visualizeAndRenderSpy = jest.spyOn(engine, 'visualizeAndRender');
    const flagSamplesDuringRetry: boolean[] = [];
    jest.spyOn(engine, 'visualizeData').mockImplementation(async () => {
      flagSamplesDuringRetry.push(engine.isShowingPayloadPreview);
      return mockOutcome;
    });

    const handlerCalls = (mockHost.onDidReceiveMessage as jest.Mock).mock.calls;
    const retryHandler = handlerCalls[handlerCalls.length - 1][0];
    await retryHandler({ type: WebviewMessageType.RETRY_VISUALIZATION });

    expect(visualizeAndRenderSpy).not.toHaveBeenCalled();
    expect(engine.visualizeData).toHaveBeenCalledWith(rawPayload, 'flowintent');
    expect(flagSamplesDuringRetry).toEqual([true]);
    expect(engine.isShowingPayloadPreview).toBe(true);
  });

  // A payload preview that is temporarily superseded by a file paint, then wins
  // paint order after all (the same interleaving mega-(a)'s test exercises),
  // must still be retryable — the retry target is restored at the paint, not
  // left cleared from the intervening file paint.
  it('restores the retry target when a payload preview wins paint order after being superseded', async () => {
    let resolveViz!: (r: VisualizeOutcome<VisualizationResult>) => void;
    jest.spyOn(engine, 'visualizeData').mockReturnValue(
      new Promise<VisualizeOutcome<VisualizationResult>>((res) => {
        resolveViz = res;
      })
    );
    const payloadPromise = engine.visualizeDataAndRender(rawPayload, extensionUri, {
      pluginId: 'flowintent',
    });

    jest.spyOn(engine, 'canVisualize').mockReturnValue(true);
    jest.spyOn(engine, 'visualize').mockResolvedValue(distinctFileResult);
    (vscode.workspace as any).textDocuments = [];
    await engine.visualizeAndRender(vscode.Uri.file('/some/file.xml'), extensionUri);

    resolveViz(mockOutcome);
    await payloadPromise;
    expect(engine.isShowingPayloadPreview).toBe(true);

    // Retry must target the payload (what's genuinely on screen), not the file
    // that painted in between.
    const visualizeAndRenderSpy = jest.spyOn(engine, 'visualizeAndRender');
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(mockOutcome);
    const handlerCalls = (mockHost.onDidReceiveMessage as jest.Mock).mock.calls;
    const retryHandler = handlerCalls[handlerCalls.length - 1][0];
    await retryHandler({ type: WebviewMessageType.RETRY_VISUALIZATION });

    expect(visualizeAndRenderSpy).not.toHaveBeenCalled();
    expect(engine.visualizeData).toHaveBeenCalledWith(rawPayload, 'flowintent');
  });

  // [3765276739]: visualizeDataAndRender never called setCurrentFile at all, so a
  // payload preview inherited whatever file name was last set (or none).
  it('sets a payload-appropriate header name via setCurrentFile, not a stale file name', async () => {
    (engine.getPluginManager().getVisualizerPluginById as jest.Mock).mockReturnValue({
      metadata: { id: 'flowintent', name: 'Flow Intent' },
    });
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(mockOutcome);

    await engine.visualizeDataAndRender(rawPayload, extensionUri, { pluginId: 'flowintent' });

    expect(mockHost.setCurrentFile).toHaveBeenCalledWith('Flow Intent');
  });

  it('falls back to the raw pluginId for the header when the plugin is not resolvable', async () => {
    (engine.getPluginManager().getVisualizerPluginById as jest.Mock).mockReturnValue(undefined);
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(mockOutcome);

    await engine.visualizeDataAndRender(rawPayload, extensionUri, { pluginId: 'flowintent' });

    expect(mockHost.setCurrentFile).toHaveBeenCalledWith('flowintent');
  });

  // [3765280350]: a payload-first panel never called startSession, so
  // trackFileVisualized/endSession/trackPanelLayout were permanent no-ops.
  it('starts a session and fires session.started/session.ended for a fresh payload-first panel', async () => {
    (engine.getPluginManager().getVisualizerPluginById as jest.Mock).mockReturnValue({
      metadata: { id: 'flowintent', name: 'Flow Intent' },
    });
    jest.spyOn(engine, 'visualizeData').mockResolvedValue(mockOutcome);

    await engine.visualizeDataAndRender(rawPayload, extensionUri, { pluginId: 'flowintent' });

    expect(mockTelemetry.sendEvent).toHaveBeenCalledWith(
      'session.started',
      expect.objectContaining({ pluginId: 'flowintent' })
    );

    const disposeCallback = (mockHost.getPanel().onDidDispose as jest.Mock).mock.calls[0][0];
    disposeCallback();

    expect(mockTelemetry.sendEvent).toHaveBeenCalledWith(
      'session.ended',
      expect.objectContaining({ endReason: 'panelClosed' }),
      expect.anything()
    );
  });
});
