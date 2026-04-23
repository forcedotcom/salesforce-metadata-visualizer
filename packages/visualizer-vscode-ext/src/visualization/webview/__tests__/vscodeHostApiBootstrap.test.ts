/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { getWebviewSetupScript } from '../vscodeHostApiBootstrap';

/**
 * Runs the webview setup script with a mock window. Returns the mock window after execution.
 * The script references acquireVsCodeApi (global in webview); we set it on globalThis for the test.
 */
function runWebviewSetupScript(): Record<string, unknown> {
  const raw = getWebviewSetupScript();
  const match = raw.match(/<script>\s*([\s\S]*?)\s*<\/script>/i);
  const scriptBody = match ? match[1].trim() : raw;
  const postMessage = jest.fn();
  const mockWindow: Record<string, unknown> = {};
  const acquireVsCodeApi = () => ({ postMessage });
  (globalThis as unknown as Record<string, unknown>).acquireVsCodeApi = acquireVsCodeApi;
  try {
    const run = new Function('window', scriptBody);
    run(mockWindow);
    return mockWindow;
  } finally {
    delete (globalThis as unknown as Record<string, unknown>).acquireVsCodeApi;
  }
}

describe('vscodeHostApiBootstrap (__ExtensionHostPostMessage)', () => {
  it('sets __ExtensionHostPostMessage as a function that is non-writable and non-configurable', () => {
    const win = runWebviewSetupScript();
    const desc = Object.getOwnPropertyDescriptor(win, '__ExtensionHostPostMessage');
    expect(desc).toBeDefined();
    expect(desc!.writable).toBe(false);
    expect(desc!.configurable).toBe(false);
    expect(typeof desc!.value).toBe('function');
  });

  it('assignment to __ExtensionHostPostMessage does not change the value', () => {
    const win = runWebviewSetupScript();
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
    const win = runWebviewSetupScript();
    expect(win).toHaveProperty('__ExtensionHostPostMessage');
    expect(() => {
      delete (win as Record<string, unknown>).__ExtensionHostPostMessage;
    }).toThrow();
    expect(win).toHaveProperty('__ExtensionHostPostMessage');
  });
});
