/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { registerListeners } from '../registerListeners';

// registerListeners registers workspace.onDidChangeTextDocument, which the shared
// vscode mock does not define — add it here.
(vscode.workspace as any).onDidChangeTextDocument = jest.fn();

describe('registerListeners — production file behavior', () => {
  let context: any;
  let engine: any;
  let telemetry: any;
  let activeEditorHandler: (editor: any) => Promise<void>;
  let saveHandler: (doc: any) => Promise<void>;

  beforeEach(() => {
    jest.clearAllMocks();

    (vscode.window.onDidChangeActiveTextEditor as jest.Mock).mockImplementation((cb: any) => {
      activeEditorHandler = cb;
      return { dispose: jest.fn() };
    });
    (vscode.workspace.onDidSaveTextDocument as jest.Mock).mockImplementation((cb: any) => {
      saveHandler = cb;
      return { dispose: jest.fn() };
    });
    (vscode.workspace.onDidChangeTextDocument as jest.Mock).mockReturnValue({ dispose: jest.fn() });
    (vscode.workspace.onDidChangeConfiguration as jest.Mock).mockReturnValue({
      dispose: jest.fn(),
    });
    (vscode.window as any).activeTextEditor = undefined;

    context = { subscriptions: [], extensionUri: vscode.Uri.file('/ext') };
    engine = {
      isShowingPayloadPreview: false,
      canVisualize: jest.fn().mockReturnValue(true),
      visualizeAndRender: jest.fn().mockResolvedValue(undefined),
      getConfig: jest.fn(() => ({ get: jest.fn(() => true) })), // autoLoad enabled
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

  describe('onDidChangeActiveTextEditor', () => {
    it('does not suppress active-editor behavior for a payload preview', async () => {
      engine.isShowingPayloadPreview = true;
      // Ignore the setContext call made at registration time; count only this invocation.
      (vscode.commands.executeCommand as jest.Mock).mockClear();
      (vscode.window.setStatusBarMessage as jest.Mock).mockClear();

      await activeEditorHandler({
        document: { fileName: '/x.xml', uri: vscode.Uri.file('/x.xml') },
      });

      expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
        'setContext',
        'sf.metadata.viz.ctx.showVisualizationButton',
        true
      );
      expect(vscode.window.setStatusBarMessage).not.toHaveBeenCalled();
    });

    it('proceeds normally (updates context) when no payload preview is showing', async () => {
      engine.isShowingPayloadPreview = false;

      await activeEditorHandler({
        document: { fileName: '/x.xml', uri: vscode.Uri.file('/x.xml') },
      });

      // setShowVisualizationBtnContext runs → executeCommand('setContext', ...) is called.
      expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
        'setContext',
        'sf.metadata.viz.ctx.showVisualizationButton',
        true
      );
    });
  });

  describe('onDidSaveTextDocument', () => {
    it('does not suppress save refresh for a payload preview', async () => {
      engine.isShowingPayloadPreview = true;
      (vscode.window.setStatusBarMessage as jest.Mock).mockClear();

      const doc = { fileName: '/x.xml', uri: vscode.Uri.file('/x.xml') };
      (vscode.window as any).visibleTextEditors = [{ document: doc }];
      await saveHandler(doc);

      expect(engine.visualizeAndRender).toHaveBeenCalled();
      expect(vscode.window.setStatusBarMessage).not.toHaveBeenCalled();
    });

    it('proceeds to refresh on save when no payload preview is showing', async () => {
      engine.isShowingPayloadPreview = false;
      (vscode.window as any).visibleTextEditors = [
        { document: { fileName: '/x.xml', uri: vscode.Uri.file('/x.xml') } },
      ];
      const doc = { fileName: '/x.xml', uri: vscode.Uri.file('/x.xml') };
      (vscode.window as any).visibleTextEditors[0].document = doc;

      await saveHandler(doc);

      expect(engine.visualizeAndRender).toHaveBeenCalled();
    });
  });
});
