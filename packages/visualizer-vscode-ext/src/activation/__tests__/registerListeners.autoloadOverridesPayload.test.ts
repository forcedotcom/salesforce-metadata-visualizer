/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { registerListeners } from '../registerListeners';
import { VisualizationMode } from '../../types/VisualizationMode';

// registerListeners registers workspace.onDidChangeTextDocument, which the shared
// vscode mock does not define — add it here.
(vscode.workspace as any).onDidChangeTextDocument = jest.fn();

describe('registerListeners — automatic file render causes', () => {
  let context: any;
  let engine: any;
  let telemetry: any;
  let activeEditorHandler: (editor: any) => Promise<void>;
  let saveHandler: (doc: any) => Promise<void>;
  let textChangeHandler: (event: any) => Promise<void>;
  let pathSequence = 0;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();

    (vscode.window.onDidChangeActiveTextEditor as jest.Mock).mockImplementation((cb: any) => {
      activeEditorHandler = cb;
      return { dispose: jest.fn() };
    });
    (vscode.workspace.onDidSaveTextDocument as jest.Mock).mockImplementation((cb: any) => {
      saveHandler = cb;
      return { dispose: jest.fn() };
    });
    (vscode.workspace.onDidChangeTextDocument as jest.Mock).mockImplementation((cb: any) => {
      textChangeHandler = cb;
      return { dispose: jest.fn() };
    });
    (vscode.workspace.onDidChangeConfiguration as jest.Mock).mockReturnValue({
      dispose: jest.fn(),
    });
    (vscode.window as any).activeTextEditor = undefined;

    context = { subscriptions: [], extensionUri: vscode.Uri.file('/ext') };
    engine = {
      activeVizPaths: [],
      canVisualize: jest.fn().mockReturnValue(true),
      visualizeAndRender: jest.fn().mockResolvedValue(undefined),
      getConfig: jest.fn(() => ({ get: jest.fn(() => true) })),
      getFileSystem: jest.fn(() => ({ extname: jest.fn(() => '.xml') })),
      getLogger: jest.fn(() => ({ warn: jest.fn() })),
      getSession: jest.fn(() => undefined),
    };
    telemetry = {
      sendEvent: jest.fn(),
      withSpan: jest
        .fn()
        .mockImplementation(async (_n: string, fn: any) => fn({ setAttribute: jest.fn() })),
    };

    registerListeners(context, engine, telemetry);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('forwards the autoload cause from an active-editor change', async () => {
    const uri = vscode.Uri.file(`/autoload-${++pathSequence}.xml`);

    await activeEditorHandler({ document: { fileName: uri.fsPath, uri } });
    await jest.runOnlyPendingTimersAsync();

    expect(engine.visualizeAndRender).toHaveBeenCalledWith(
      uri,
      context.extensionUri,
      VisualizationMode.PRO_CODE,
      undefined,
      'autoload'
    );
  });

  it('forwards the saveRefresh cause without a payload-preview guard', async () => {
    const uri = vscode.Uri.file('/save.xml');
    const document = { fileName: uri.fsPath, uri };
    (vscode.window as any).visibleTextEditors = [{ document }];

    await saveHandler(document);

    expect(engine.visualizeAndRender).toHaveBeenCalledWith(
      uri,
      context.extensionUri,
      VisualizationMode.PRO_CODE,
      undefined,
      'saveRefresh'
    );
  });

  it('forwards the textChangeRefresh cause for an active visualization path', async () => {
    const uri = vscode.Uri.file('/dependency.xml');
    engine.activeVizPaths = [uri.fsPath];

    await textChangeHandler({ document: { fileName: uri.fsPath, uri } });
    await jest.runOnlyPendingTimersAsync();

    expect(engine.visualizeAndRender).toHaveBeenCalledWith(
      uri,
      context.extensionUri,
      VisualizationMode.PRO_CODE,
      undefined,
      'textChangeRefresh'
    );
  });
});
