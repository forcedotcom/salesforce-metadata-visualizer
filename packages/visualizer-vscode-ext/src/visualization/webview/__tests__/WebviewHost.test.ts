/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

jest.mock('@salesforce/metadata-core-sdk', () => ({
  Logger: jest.fn().mockImplementation(() => ({
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  })),
}));

import * as vscode from 'vscode';
import { WebviewHost } from '../WebviewHost';

jest.mock('../templates/LoadingTemplate', () => ({
  LoadingTemplate: { generate: jest.fn(() => '<loading>') },
}));
jest.mock('../templates/UnsupportedTemplate', () => ({
  UnsupportedTemplate: { generate: jest.fn(() => '<unsupported>') },
}));
jest.mock('../templates/HeaderBarTemplate', () => ({
  HeaderBarTemplate: { wrapContent: jest.fn((html: string) => html) },
}));
jest.mock('../vscodeHostApiBootstrap', () => ({
  injectWebviewSetup: jest.fn((html: string) => html),
}));

// Add missing vscode mock properties
(vscode.window as any).tabGroups = { all: [] };
(vscode.window as any).onDidChangeActiveColorTheme = jest.fn(() => ({ dispose: jest.fn() }));

// Enhance createWebviewPanel mock to return a richer panel
function createMockPanel() {
  return {
    webview: {
      html: '',
      postMessage: jest.fn().mockResolvedValue(true),
      onDidReceiveMessage: jest.fn(() => ({ dispose: jest.fn() })),
      asWebviewUri: jest.fn((uri: any) => uri),
      options: {},
    },
    dispose: jest.fn(),
    onDidDispose: jest.fn(),
    onDidChangeViewState: jest.fn(),
    reveal: jest.fn(),
    visible: true,
    viewColumn: 1,
    active: true,
  };
}

const extensionUri = vscode.Uri.file('/mock/ext');

beforeEach(() => {
  jest.clearAllMocks();
  (WebviewHost as any).currentInstance = undefined;
  (WebviewHost as any).telemetry = undefined;
  (vscode.window.createWebviewPanel as jest.Mock).mockReturnValue(createMockPanel());
});

describe('WebviewHost', () => {
  describe('createOrShow', () => {
    it('creates a new panel', () => {
      const host = WebviewHost.createOrShow(extensionUri, 'test.xml');
      expect(host).toBeDefined();
      expect(vscode.window.createWebviewPanel).toHaveBeenCalled();
    });

    it('reuses existing panel on second call', () => {
      const first = WebviewHost.createOrShow(extensionUri, 'a.xml');
      const second = WebviewHost.createOrShow(extensionUri, 'b.xml');
      expect(first).toBe(second);
      expect(vscode.window.createWebviewPanel).toHaveBeenCalledTimes(1);
    });
  });

  describe('fromExisting', () => {
    it('does not set singleton', () => {
      const panel = createMockPanel() as any;
      const host = WebviewHost.fromExisting(panel, extensionUri, 'test.xml');
      expect(host).toBeDefined();
      expect(WebviewHost.currentPanel).toBeUndefined();
    });
  });

  describe('currentPanel', () => {
    it('returns undefined when no panel exists', () => {
      expect(WebviewHost.currentPanel).toBeUndefined();
    });

    it('returns instance after createOrShow', () => {
      const host = WebviewHost.createOrShow(extensionUri, 'test.xml');
      expect(WebviewHost.currentPanel).toBe(host);
    });
  });

  describe('showContent', () => {
    it('sets webview html', () => {
      const host = WebviewHost.createOrShow(extensionUri, 'test.xml');
      host.showContent('<div>hello</div>');
      const panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results[0].value;
      expect(panel.webview.html).toContain('hello');
    });
  });

  describe('showLoading', () => {
    it('sets loading html', () => {
      const host = WebviewHost.createOrShow(extensionUri, 'test.xml');
      host.showLoading('Please wait...');
      const panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results[0].value;
      expect(panel.webview.html).toContain('<loading>');
    });
  });

  describe('showUnsupported', () => {
    it('sets unsupported html', () => {
      const host = WebviewHost.createOrShow(extensionUri, 'test.xml');
      host.showUnsupported('bad.txt');
      const panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results[0].value;
      expect(panel.webview.html).toContain('<unsupported>');
    });
  });

  describe('setCurrentFile', () => {
    it('updates the current file name used in headers', () => {
      const host = WebviewHost.createOrShow(extensionUri, 'test.xml');
      host.setCurrentFile('myFile.xml');
      // Verify it doesn't throw and the file name is used on next showContent
      host.showContent('<div>content</div>');
      const { HeaderBarTemplate } = jest.requireMock('../templates/HeaderBarTemplate') as any;
      expect(HeaderBarTemplate.wrapContent).toHaveBeenCalledWith('<div>content</div>', {
        fileName: 'myFile.xml',
      });
    });
  });

  describe('dispose', () => {
    it('clears singleton and disposes panel', () => {
      const host = WebviewHost.createOrShow(extensionUri, 'test.xml');
      expect(WebviewHost.currentPanel).toBe(host);

      host.dispose();
      expect(WebviewHost.currentPanel).toBeUndefined();
      expect(vscode.commands.executeCommand).toHaveBeenCalledWith(
        'setContext',
        'sf.metadata.viz.ctx.webviewActive',
        false
      );
    });
  });

  describe('postMessage', () => {
    it('delegates to webview postMessage', () => {
      const host = WebviewHost.createOrShow(extensionUri, 'test.xml');
      const panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results[0].value;
      host.postMessage({ type: 'test' });
      expect(panel.webview.postMessage).toHaveBeenCalledWith({ type: 'test' });
    });
  });
});
