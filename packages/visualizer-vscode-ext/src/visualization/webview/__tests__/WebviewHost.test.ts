/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { WebviewHost } from '../WebviewHost';
import * as vscode from 'vscode';

// Mock @salesforce/metadata-core-sdk
jest.mock('@salesforce/metadata-core-sdk', () => ({
  Logger: jest.fn().mockImplementation(() => ({
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  })),
  WebviewMessageType: {
    PLUGIN_ERROR: 'PLUGIN_ERROR',
    RETRY_VISUALIZATION: 'RETRY_VISUALIZATION',
    COPY_STACK_TRACE: 'COPY_STACK_TRACE',
    OPEN_SETTINGS: 'openSettings',
  },
  VALID_MESSAGE_TYPES: new Set([
    'PLUGIN_ERROR',
    'RETRY_VISUALIZATION',
    'COPY_STACK_TRACE',
    'openSettings',
  ]),
}));

// Mock template modules
jest.mock('../templates/LoadingTemplate', () => ({
  LoadingTemplate: {
    generate: jest.fn((message: string) => `<div>Loading: ${message}</div>`),
  },
}));

jest.mock('../templates/UnsupportedTemplate', () => ({
  UnsupportedTemplate: {
    generate: jest.fn((fileName?: string) => `<div>Unsupported: ${fileName}</div>`),
  },
}));

jest.mock('../templates/HeaderBarTemplate', () => ({
  HeaderBarTemplate: {
    wrapContent: jest.fn(
      (html: string, options: any) => `<header>${options.fileName}</header>${html}`
    ),
  },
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
  WebviewHost.reset();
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
      expect(panel.webview.html).toContain('Loading: Please wait...');
    });
  });

  describe('showUnsupported', () => {
    it('sets unsupported html', () => {
      const host = WebviewHost.createOrShow(extensionUri, 'test.xml');
      host.showUnsupported('bad.txt');
      const panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results[0].value;
      expect(panel.webview.html).toContain('Unsupported: bad.txt');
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
      const message = { type: 'PLUGIN_ERROR' as const, payload: { error: 'test' } };
      host.postMessage(message);
      expect(panel.webview.postMessage).toHaveBeenCalledWith(message);
    });
  });

  describe('onDidReceiveMessage', () => {
    it('invokes handler with received message', async () => {
      const host = WebviewHost.createOrShow(extensionUri, 'test.xml');
      const panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results[0].value;

      const handler = jest.fn();
      host.onDidReceiveMessage(handler);

      const registeredCallback = (panel.webview.onDidReceiveMessage as jest.Mock).mock.calls[0][0];
      await registeredCallback({ type: 'PLUGIN_ERROR' });

      expect(handler).toHaveBeenCalledWith({ type: 'PLUGIN_ERROR' });
    });

    it('catches handler errors and sends telemetry', async () => {
      const mockTelemetry = { sendException: jest.fn() };
      WebviewHost.setTelemetry(mockTelemetry as any);

      const host = WebviewHost.createOrShow(extensionUri, 'test.xml');
      const panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results[0].value;

      const error = new Error('handler boom');
      host.onDidReceiveMessage(() => {
        throw error;
      });

      const registeredCallback = (panel.webview.onDidReceiveMessage as jest.Mock).mock.calls[0][0];
      await registeredCallback({ type: 'PLUGIN_ERROR' });

      expect(mockTelemetry.sendException).toHaveBeenCalledWith(
        'webview.messageHandler.error',
        error,
        { messageType: 'PLUGIN_ERROR' }
      );
    });

    it('ignores messages with invalid type', async () => {
      const host = WebviewHost.createOrShow(extensionUri, 'test.xml');
      const panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results[0].value;

      const handler = jest.fn();
      host.onDidReceiveMessage(handler);

      const registeredCallback = (panel.webview.onDidReceiveMessage as jest.Mock).mock.calls[0][0];
      await registeredCallback({ type: 'invalid-type' });
      await registeredCallback({ noType: true });

      // Handler should not be called for invalid message types
      expect(handler).not.toHaveBeenCalled();
    });
  });

  // mega-(h): a render that was in flight when the panel closed (its
  // async work resolves after dispose()) must not write to the disposed panel.
  describe('no-op after dispose (mega-(h))', () => {
    it('showContent/showLoading/showUnsupported/showUnsavedChanges no-op without throwing', () => {
      const host = WebviewHost.createOrShow(extensionUri, 'test.xml');
      const panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results[0].value;
      host.dispose();
      panel.webview.html = 'untouched';

      expect(() => host.showContent('<div>late</div>')).not.toThrow();
      expect(() => host.showLoading('late')).not.toThrow();
      expect(() => host.showUnsupported('late.txt')).not.toThrow();
      expect(() => host.showUnsavedChanges()).not.toThrow();
      expect(panel.webview.html).toBe('untouched');
    });

    it('postMessage resolves false instead of delegating to the disposed webview', async () => {
      const host = WebviewHost.createOrShow(extensionUri, 'test.xml');
      const panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results[0].value;
      host.dispose();
      (panel.webview.postMessage as jest.Mock).mockClear();

      const result = await host.postMessage({ type: 'PLUGIN_ERROR' as const, payload: {} });

      expect(result).toBe(false);
      expect(panel.webview.postMessage).not.toHaveBeenCalled();
    });
  });

  describe('reloadWebview (theme change)', () => {
    it('reloads content when theme changes and lastHtml is set', () => {
      const host = WebviewHost.createOrShow(extensionUri, 'test.xml');
      const panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results[0].value;

      host.showContent('<div>themed content</div>');
      const htmlAfterShow = panel.webview.html;

      const themeCallback = (vscode.window.onDidChangeActiveColorTheme as jest.Mock).mock
        .calls[0][0];
      themeCallback();

      expect(panel.webview.html).toBe(htmlAfterShow);
    });

    it('does not reload when no content has been shown', () => {
      WebviewHost.createOrShow(extensionUri, 'test.xml');
      const panel = (vscode.window.createWebviewPanel as jest.Mock).mock.results[0].value;

      panel.webview.html = '';
      const themeCallback = (vscode.window.onDidChangeActiveColorTheme as jest.Mock).mock
        .calls[0][0];
      themeCallback();

      expect(panel.webview.html).toBe('');
    });
  });
});
