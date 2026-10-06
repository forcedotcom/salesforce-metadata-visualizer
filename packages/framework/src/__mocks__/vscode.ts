/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

export const Uri = {
  file: (path: string) => ({ fsPath: path, scheme: 'file', path }),
  parse: (uri: string) => ({ fsPath: uri, scheme: 'file', path: uri }),
  joinPath: (...parts: any[]) => ({
    fsPath: parts.join('/'),
    scheme: 'file',
    path: parts.join('/'),
  }),
};

export const window = {
  showInformationMessage: jest.fn(),
  showErrorMessage: jest.fn(),
  showWarningMessage: jest.fn(),
  setStatusBarMessage: jest.fn(),
  createOutputChannel: jest.fn(() => ({
    appendLine: jest.fn(),
    append: jest.fn(),
    show: jest.fn(),
    dispose: jest.fn(),
    clear: jest.fn(),
  })),
  createWebviewPanel: jest.fn(() => ({
    webview: {
      html: '',
      postMessage: jest.fn(),
      onDidReceiveMessage: jest.fn(),
      asWebviewUri: jest.fn((uri) => uri),
    },
    dispose: jest.fn(),
    onDidDispose: jest.fn(),
    reveal: jest.fn(),
    visible: true,
    viewColumn: 1,
  })),
  activeTextEditor: undefined,
  visibleTextEditors: [],
  onDidChangeActiveTextEditor: jest.fn(),
  onDidChangeVisibleTextEditors: jest.fn(),
  onDidChangeTextEditorSelection: jest.fn(),
  onDidChangeTextEditorVisibleRanges: jest.fn(),
  onDidChangeTextEditorOptions: jest.fn(),
  onDidChangeTextEditorViewColumn: jest.fn(),
};

export const workspace = {
  getConfiguration: jest.fn(() => ({
    get: jest.fn((key: string, defaultValue?: any) => defaultValue),
    update: jest.fn(),
    has: jest.fn(() => true),
    inspect: jest.fn(),
  })),
  workspaceFolders: [],
  fs: {
    readFile: jest.fn(),
    writeFile: jest.fn(),
    delete: jest.fn(),
    readDirectory: jest.fn(),
    createDirectory: jest.fn(),
    stat: jest.fn(),
  },
  onDidSaveTextDocument: jest.fn(),
  onDidChangeConfiguration: jest.fn(),
  onDidChangeWorkspaceFolders: jest.fn(),
  findFiles: jest.fn(() => Promise.resolve([])),
  openTextDocument: jest.fn(),
  createFileSystemWatcher: jest.fn(() => ({
    onDidChange: jest.fn(),
    onDidCreate: jest.fn(),
    onDidDelete: jest.fn(),
    dispose: jest.fn(),
  })),
};

export class RelativePattern {
  constructor(
    public readonly base: any,
    public readonly pattern: string
  ) {}
}

export const commands = {
  registerCommand: jest.fn((_command: string, _callback: Function) => ({
    dispose: jest.fn(),
  })),
  executeCommand: jest.fn(),
  getCommands: jest.fn(() => Promise.resolve([])),
};

export const env = {
  clipboard: {
    writeText: jest.fn(() => Promise.resolve()),
    readText: jest.fn(() => Promise.resolve('')),
  },
};

export const extensions = {
  getExtension: jest.fn(() => ({ isActive: true })),
};

export const ViewColumn = {
  One: 1,
  Two: 2,
  Three: 3,
  Four: 4,
  Five: 5,
  Six: 6,
  Seven: 7,
  Eight: 8,
  Nine: 9,
  Active: -1,
  Beside: -2,
};

export const WebviewPanelSerializer = jest.fn();

export class ExtensionContext {
  subscriptions: any[] = [];
  workspaceState: any = {
    get: jest.fn(),
    update: jest.fn(),
  };
  globalState: any = {
    get: jest.fn(),
    update: jest.fn(),
    keys: jest.fn(() => []),
  };
  extensionPath: string = '/mock/extension/path';
  extensionUri = Uri.file(this.extensionPath);
  storagePath = '/mock/storage/path';
  globalStoragePath = '/mock/global/storage/path';
  logPath = '/mock/log/path';
  storageUri = Uri.file('/mock/storage/path');
  globalStorageUri = Uri.file('/mock/global/storage/path');
  logUri = Uri.file('/mock/log/path');
  extensionMode = 3; // ExtensionMode.Development
  asAbsolutePath(relativePath: string): string {
    return `${this.extensionPath}/${relativePath}`;
  }
}

export const Position = jest.fn();
export const Range = jest.fn();
export const Selection = jest.fn();
export const TextDocument = jest.fn();
export const TextEditor = jest.fn();
export const WorkspaceEdit = jest.fn();
export const EventEmitter = jest.fn(() => ({
  event: jest.fn(),
  fire: jest.fn(),
  dispose: jest.fn(),
}));
export const CancellationTokenSource = jest.fn();
export const Disposable = jest.fn(() => ({
  dispose: jest.fn(),
}));
