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

describe('registerListeners — payload-preview guards', () => {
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
    it('early-returns without rendering when a payload preview is showing', async () => {
      engine.isShowingPayloadPreview = true;
      // Ignore the setContext call made at registration time; count only this invocation.
      (vscode.commands.executeCommand as jest.Mock).mockClear();
      (vscode.window.setStatusBarMessage as jest.Mock).mockClear();

      await activeEditorHandler({
        document: { fileName: '/x.xml', uri: vscode.Uri.file('/x.xml') },
      });

      expect(engine.visualizeAndRender).not.toHaveBeenCalled();
      // The button-context update is also skipped (guard is before it).
      expect(vscode.commands.executeCommand).not.toHaveBeenCalled();
      // [6546794] surface a low-noise hint pointing at closing the panel to resume.
      expect(vscode.window.setStatusBarMessage).toHaveBeenCalledTimes(1);
      const [msg] = (vscode.window.setStatusBarMessage as jest.Mock).mock.calls[0];
      expect(msg).toMatch(/close/i);
      expect(msg).toMatch(/preview/i);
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
    it('early-returns without rendering when a payload preview is showing', async () => {
      engine.isShowingPayloadPreview = true;
      (vscode.window.setStatusBarMessage as jest.Mock).mockClear();

      await saveHandler({ fileName: '/x.xml', uri: vscode.Uri.file('/x.xml') });

      expect(engine.visualizeAndRender).not.toHaveBeenCalled();
      // [6546796] surface a low-noise hint pointing at closing the panel to resume.
      expect(vscode.window.setStatusBarMessage).toHaveBeenCalledTimes(1);
      const [msg] = (vscode.window.setStatusBarMessage as jest.Mock).mock.calls[0];
      expect(msg).toMatch(/close/i);
      expect(msg).toMatch(/preview/i);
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
