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

describe('vscodeHostApiBootstrap (__hostChannel)', () => {
  it('sets __hostChannel as frozen object with postMessage and non-writable/non-configurable', () => {
    const win = runWebviewSetupScript();
    const desc = Object.getOwnPropertyDescriptor(win, '__hostChannel');
    expect(desc).toBeDefined();
    expect(desc!.writable).toBe(false);
    expect(desc!.configurable).toBe(false);
    expect(typeof desc!.value).toBe('object');
    expect(desc!.value).not.toBeNull();
    expect(typeof (desc!.value as Record<string, unknown>).postMessage).toBe('function');
    expect(Object.isFrozen(desc!.value)).toBe(true);
  });

  it('assignment to __hostChannel does not change the value', () => {
    const win = runWebviewSetupScript();
    const originalChannel = win.__hostChannel;
    const fakeChannel = { postMessage: jest.fn() };
    try {
      (win as Record<string, unknown>).__hostChannel = fakeChannel;
    } catch {
      // Strict mode: assignment throws; that's acceptable
    }
    expect(win.__hostChannel).toBe(originalChannel);
    expect(win.__hostChannel).not.toBe(fakeChannel);
  });

  it('__hostChannel cannot be deleted', () => {
    const win = runWebviewSetupScript();
    expect(win).toHaveProperty('__hostChannel');
    expect(() => {
      delete (win as Record<string, unknown>).__hostChannel;
    }).toThrow();
    expect(win).toHaveProperty('__hostChannel');
  });
});
