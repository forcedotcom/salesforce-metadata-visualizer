/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { getWebviewSetupScript } from '../vscodeHostApiBootstrap';

/**
 * Runs the webview setup script with a mock window. Returns the mock window after execution.
 * The script references acquireVsCodeApi (global in webview); we set it on globalThis for the test.
 */
function runWebviewSetupScript(renderId?: string): {
  win: Record<string, any>;
  postMessage: jest.Mock;
} {
  const raw = getWebviewSetupScript(renderId);
  const match = raw.match(/<script>\s*([\s\S]*?)\s*<\/script>/i);
  const scriptBody = match ? match[1].trim() : raw;
  const postMessage = jest.fn();
  const mockWindow: Record<string, unknown> = {};
  const acquireVsCodeApi = () => ({ postMessage });
  (globalThis as unknown as Record<string, unknown>).acquireVsCodeApi = acquireVsCodeApi;
  try {
    const run = new Function('window', scriptBody);
    run(mockWindow);
    return { win: mockWindow, postMessage };
  } finally {
    delete (globalThis as unknown as Record<string, unknown>).acquireVsCodeApi;
  }
}

describe('vscodeHostApiBootstrap (__ExtensionHostPostMessage)', () => {
  it('sets __ExtensionHostPostMessage as a function that is non-writable and non-configurable', () => {
    const { win } = runWebviewSetupScript();
    const desc = Object.getOwnPropertyDescriptor(win, '__ExtensionHostPostMessage');
    expect(desc).toBeDefined();
    expect(desc!.writable).toBe(false);
    expect(desc!.configurable).toBe(false);
    expect(typeof desc!.value).toBe('function');
  });

  it('assignment to __ExtensionHostPostMessage does not change the value', () => {
    const { win } = runWebviewSetupScript();
    const originalPostMessage = win.__ExtensionHostPostMessage;
    const fakePostMessage = jest.fn();
    try {
      (win as Record<string, unknown>).__ExtensionHostPostMessage = fakePostMessage;
    } catch {
      // Strict mode: assignment throws; that's acceptable
    }
    expect(win.__ExtensionHostPostMessage).toBe(originalPostMessage);
    expect(win.__ExtensionHostPostMessage).not.toBe(fakePostMessage);
  });

  it('__ExtensionHostPostMessage cannot be deleted', () => {
    const { win } = runWebviewSetupScript();
    expect(win).toHaveProperty('__ExtensionHostPostMessage');
    expect(() => {
      delete (win as Record<string, unknown>).__ExtensionHostPostMessage;
    }).toThrow();
    expect(win).toHaveProperty('__ExtensionHostPostMessage');
  });

  it('stamps the immutable render id last on SDK and direct host API messages', () => {
    const { win, postMessage } = runWebviewSetupScript('render-current');

    win.__ExtensionHostPostMessage({ type: 'REQUEST_PLUGIN_DATA', renderId: 'spoofed' });
    win.getHostApi().postMessage({ type: 'retryVisualization', renderId: 'spoofed' });

    expect(postMessage).toHaveBeenNthCalledWith(1, {
      type: 'REQUEST_PLUGIN_DATA',
      renderId: 'render-current',
    });
    expect(postMessage).toHaveBeenNthCalledWith(2, {
      type: 'retryVisualization',
      renderId: 'render-current',
    });
    expect(win.__ExtensionHostExpectedRenderId).toBe('render-current');
    expect(Object.getOwnPropertyDescriptor(win, '__ExtensionHostExpectedRenderId')).toMatchObject({
      writable: false,
      configurable: false,
    });
  });

  it('keeps browser-compatible unscoped messages unchanged when no render id is supplied', () => {
    const { win, postMessage } = runWebviewSetupScript();
    const message = { type: 'openSettings' };

    win.getHostApi().postMessage(message);

    expect(postMessage).toHaveBeenCalledWith(message);
    expect(win).not.toHaveProperty('__ExtensionHostExpectedRenderId');
  });
});
