/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { registerCommands } from '../registerCommands';

jest.mock('@salesforce/metadata-plugins', () => ({ getAllVisualizers: jest.fn(() => []) }));

// The shared vscode mock's Uri is a plain object, but registerCommands uses `instanceof vscode.Uri`.
class FakeUri {
  constructor(
    readonly scheme: string,
    readonly fsPath: string
  ) {}
  get path(): string {
    return this.fsPath;
  }
  static file(path: string): FakeUri {
    return new FakeUri('file', path);
  }
  static parse(value: string): FakeUri {
    return new FakeUri('file', value);
  }
}

describe('registerCommands — sf.metadata.viz.showVisualizer path resolution', () => {
  const COMMAND_ID = 'sf.metadata.viz.showVisualizer';
  const handlers = new Map<string, (...args: any[]) => any>();
  const extensionUri = { fsPath: '/ext', scheme: 'file', path: '/ext' };
  const workspaceUri = 'file:///workspace/project';
  let engine: any;
  let warn: jest.Mock;
  const originalUri = vscode.Uri;
  let fileSpy: jest.SpyInstance;
  let parseSpy: jest.SpyInstance;

  const run = async (arg?: unknown) => {
    await handlers.get(COMMAND_ID)!(arg);
  };

  const renderedUri = () => engine.visualizeAndRender.mock.calls[0][0];

  beforeEach(() => {
    jest.clearAllMocks();
    handlers.clear();
    (vscode.commands.registerCommand as jest.Mock).mockImplementation((id, handler) => {
      handlers.set(id, handler);
      return { dispose: jest.fn() };
    });
    (vscode.extensions.getExtension as jest.Mock).mockReturnValue({ isActive: true });
    (vscode.workspace as any).workspaceFolders = [{ uri: { toString: () => workspaceUri } }];
    (vscode.window as any).visibleTextEditors = [];
    (vscode.window as any).showTextDocument = jest.fn().mockResolvedValue(undefined);

    (vscode as any).Uri = FakeUri;
    fileSpy = jest.spyOn(vscode.Uri, 'file');
    parseSpy = jest.spyOn(vscode.Uri, 'parse');

    warn = jest.fn();
    engine = {
      visualizeAndRender: jest.fn().mockResolvedValue(undefined),
      getLogger: jest.fn(() => ({ warn, info: jest.fn() })),
      getPluginManager: jest.fn(() => ({ onDidChangePluginRegistry: jest.fn(() => jest.fn()) })),
    };
    registerCommands({ subscriptions: [], extensionUri } as any, engine, {
      sendEvent: jest.fn(),
      sendException: jest.fn(),
    } as any);
  });

  afterEach(() => {
    fileSpy.mockRestore();
    parseSpy.mockRestore();
    (vscode as any).Uri = originalUri;
  });

  describe('Windows absolute paths', () => {
    it.each([
      ['drive letter with backslashes', 'C:\\proj\\force-app\\Home.flow-meta.xml'],
      ['drive letter with forward slashes', 'C:/proj/force-app/Home.flow-meta.xml'],
      ['lowercase drive letter', 'c:\\proj\\force-app\\Home.flow-meta.xml'],
      ['UNC path', '\\\\server\\share\\proj\\Home.flow-meta.xml'],
    ])('resolves %s via Uri.file, untouched', async (_label, input) => {
      await run(input);

      expect(fileSpy).toHaveBeenCalledWith(input);
      expect(parseSpy).not.toHaveBeenCalled();
      expect(renderedUri().fsPath).toBe(input);
      expect(renderedUri().scheme).toBe('file');
    });

    it('does not need a workspace folder', async () => {
      (vscode.workspace as any).workspaceFolders = [];

      await run('C:\\outside\\Home.flow-meta.xml');

      expect(engine.visualizeAndRender).toHaveBeenCalledTimes(1);
      expect(warn).not.toHaveBeenCalled();
    });
  });

  describe('relative and POSIX paths', () => {
    it('resolves a relative path against the first workspace folder', async () => {
      await run('force-app/main/Home.flow-meta.xml');

      expect(fileSpy).not.toHaveBeenCalled();
      expect(parseSpy).toHaveBeenCalledWith(`${workspaceUri}/force-app/main/Home.flow-meta.xml`);
    });

    it('normalizes backslashes in relative paths', async () => {
      await run('force-app\\main\\Home.flow-meta.xml');

      expect(parseSpy).toHaveBeenCalledWith(`${workspaceUri}/force-app/main/Home.flow-meta.xml`);
    });

    it('resolves a POSIX absolute path from the workspace root URI', async () => {
      await run('/abs/Home.flow-meta.xml');

      expect(fileSpy).not.toHaveBeenCalled();
      expect(parseSpy).toHaveBeenCalledWith('file:///abs/Home.flow-meta.xml');
    });

    it('warns and does not visualize a relative path with no workspace folder', async () => {
      (vscode.workspace as any).workspaceFolders = [];
      (vscode.window as any).activeTextEditor = undefined;

      await run('force-app/Home.flow-meta.xml');

      expect(warn).toHaveBeenCalledWith(
        'No workspace folder found to resolve relative path:',
        'force-app/Home.flow-meta.xml'
      );
      expect(engine.visualizeAndRender).not.toHaveBeenCalled();
    });
  });

  describe('non-string arguments', () => {
    it('passes a Uri argument straight through', async () => {
      const uri = new FakeUri('file', '/a/b.xml');

      await run(uri);

      expect(renderedUri()).toBe(uri);
      expect(fileSpy).not.toHaveBeenCalled();
      expect(parseSpy).not.toHaveBeenCalled();
    });

    it('treats an empty string as no target', async () => {
      (vscode.window as any).activeTextEditor = undefined;

      await run('');

      expect(engine.visualizeAndRender).not.toHaveBeenCalled();
      expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
        'Please select a file to visualize.'
      );
    });
  });
});
