/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { WebviewMessageType } from '../../webviewMessageTypes';
import { sendTelemetryToHost, sendToHost } from '../HostCommunicationUtils';
import type { TelemetryEventPayload } from '../telemetry/telemetryEvents';

const PAYLOAD: TelemetryEventPayload = {
  schemaVersion: 1,
  name: 'vibeEdit.selectMode',
  properties: { action: 'enter' },
  measurements: {},
};

describe('sendTelemetryToHost (silent sender)', () => {
  const globals = globalThis as unknown as { window?: unknown };
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    errorSpy.mockRestore();
    delete globals.window;
  });

  it('posts a TELEMETRY_EVENT through __ExtensionHostPostMessage', () => {
    const outbound = jest.fn();
    globals.window = { __ExtensionHostPostMessage: outbound };

    expect(sendTelemetryToHost(PAYLOAD)).toBe(true);
    expect(outbound).toHaveBeenCalledWith({
      type: WebviewMessageType.TELEMETRY_EVENT,
      payload: PAYLOAD,
    });
  });

  it('falls back to window.parent.postMessage', () => {
    const postMessage = jest.fn();
    globals.window = { parent: { postMessage }, location: { origin: 'https://host.example' } };

    expect(sendTelemetryToHost(PAYLOAD)).toBe(true);
    expect(postMessage).toHaveBeenCalledWith(
      { type: WebviewMessageType.TELEMETRY_EVENT, payload: PAYLOAD },
      'https://host.example'
    );
  });

  it('returns false and logs nothing when there is no window', () => {
    expect(sendTelemetryToHost(PAYLOAD)).toBe(false);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('returns false and logs nothing when there is no channel', () => {
    const win: Record<string, unknown> = {};
    win.parent = win;
    globals.window = win;

    expect(sendTelemetryToHost(PAYLOAD)).toBe(false);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('returns false and logs nothing when __ExtensionHostPostMessage throws', () => {
    const win: Record<string, unknown> = {
      __ExtensionHostPostMessage: () => {
        throw new Error('channel down');
      },
    };
    win.parent = win;
    globals.window = win;

    expect(() => sendTelemetryToHost(PAYLOAD)).not.toThrow();
    expect(sendTelemetryToHost(PAYLOAD)).toBe(false);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('falls through to window.parent, silently, when the primary channel throws', () => {
    const postMessage = jest.fn();
    globals.window = {
      __ExtensionHostPostMessage: () => {
        throw new Error('channel down');
      },
      parent: { postMessage },
    };

    expect(sendTelemetryToHost(PAYLOAD)).toBe(true);
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  describe('sendToHost keeps logging (behavior unchanged)', () => {
    it('logs when there is no window', () => {
      expect(sendToHost({ type: WebviewMessageType.REQUEST_PLUGIN_DATA })).toBe(false);
      expect(errorSpy).toHaveBeenCalledWith('[sendToHost] Not in browser context');
    });

    it('logs when there is no channel', () => {
      const win: Record<string, unknown> = {};
      win.parent = win;
      globals.window = win;

      expect(sendToHost({ type: WebviewMessageType.REQUEST_PLUGIN_DATA })).toBe(false);
      expect(errorSpy).toHaveBeenCalledWith('[sendToHost] No host communication channel available');
    });

    it('logs the primary-channel error with its original message and argument', () => {
      const error = new Error('channel down');
      const win: Record<string, unknown> = {
        __ExtensionHostPostMessage: () => {
          throw error;
        },
      };
      win.parent = win;
      globals.window = win;

      expect(sendToHost({ type: WebviewMessageType.REQUEST_PLUGIN_DATA })).toBe(false);
      expect(errorSpy).toHaveBeenCalledWith(
        '[sendToHost] Error sending via __ExtensionHostPostMessage:',
        error
      );
      expect(errorSpy).toHaveBeenCalledWith('[sendToHost] No host communication channel available');
    });
  });
});
