/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { WebviewMessageType } from '../../webviewMessageTypes';
import { getPluginData, onDataUpdate, submitEditToHost } from '../HostCommunicationUtils';

describe('HostCommunicationUtils render correlation', () => {
  let listeners: Array<(event: MessageEvent) => void>;
  let outbound: jest.Mock;

  const installWindow = (expectedRenderId?: string): void => {
    listeners = [];
    outbound = jest.fn();
    const fakeWindow: Record<string, unknown> = {
      __ExtensionHostPostMessage: outbound,
      addEventListener: jest.fn((type: string, listener: (event: MessageEvent) => void) => {
        if (type === 'message') {
          listeners.push(listener);
        }
      }),
      removeEventListener: jest.fn((type: string, listener: (event: MessageEvent) => void) => {
        if (type === 'message') {
          listeners = listeners.filter((candidate) => candidate !== listener);
        }
      }),
      setTimeout,
      clearTimeout,
    };
    fakeWindow.parent = fakeWindow;
    if (expectedRenderId !== undefined) {
      fakeWindow.__ExtensionHostExpectedRenderId = expectedRenderId;
    }
    (globalThis as unknown as { window: Window }).window = fakeWindow as unknown as Window;
  };

  const emit = (data: unknown): void => {
    for (const listener of [...listeners]) {
      listener({ data, source: null } as MessageEvent);
    }
  };

  afterEach(() => {
    delete (globalThis as unknown as { window?: Window }).window;
  });

  it('ignores a stale response and resolves only the response for the immutable page id', async () => {
    installWindow('render-current');
    const pending = getPluginData(1000);

    emit({
      type: WebviewMessageType.PLUGIN_DATA_RESPONSE,
      renderId: 'render-stale',
      payload: { data: { stale: true } },
    });
    emit({
      type: WebviewMessageType.PLUGIN_DATA_RESPONSE,
      renderId: 'render-current',
      payload: { data: { current: true } },
    });

    await expect(pending).resolves.toEqual({ data: { current: true } });
    expect(outbound).toHaveBeenCalledWith({ type: WebviewMessageType.REQUEST_PLUGIN_DATA });
  });

  it('filters stale updates only when the host installed an expected render id', () => {
    installWindow('render-current');
    const callback = jest.fn();
    const unsubscribe = onDataUpdate(callback);

    emit({
      type: WebviewMessageType.PLUGIN_DATA_UPDATE,
      renderId: 'render-stale',
      payload: { data: { stale: true } },
    });
    emit({
      type: WebviewMessageType.PLUGIN_DATA_UPDATE,
      renderId: 'render-current',
      payload: { data: { current: true } },
    });

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith({ data: { current: true } });
    unsubscribe();
  });

  it('preserves the existing browser protocol when no expected render id exists', () => {
    installWindow();
    const callback = jest.fn();
    const unsubscribe = onDataUpdate(callback);

    emit({
      type: WebviewMessageType.PLUGIN_DATA_UPDATE,
      payload: { data: { browser: true } },
    });

    expect(callback).toHaveBeenCalledWith({ data: { browser: true } });
    unsubscribe();
  });

  it('resolves only the acknowledged VS Code edit request', async () => {
    installWindow('render-current');
    (window as unknown as { getHostApi: () => unknown }).getHostApi = () => ({});
    const pending = submitEditToHost({ prompt: 'Rename this', attachments: [] });
    const requestId = outbound.mock.calls[0][0].requestId;

    emit({
      type: WebviewMessageType.SUBMIT_EDIT_RESULT,
      renderId: 'render-current',
      payload: { requestId: 'wrong', result: { delivered: true, channel: 'vibes.submit' } },
    });
    emit({
      type: WebviewMessageType.SUBMIT_EDIT_RESULT,
      renderId: 'render-current',
      payload: {
        requestId,
        result: { delivered: true, channel: 'vibes.submit', conversationId: 'conv-1' },
      },
    });

    await expect(pending).resolves.toEqual({
      requestId,
      result: { delivered: true, channel: 'vibes.submit', conversationId: 'conv-1' },
    });
  });
});
