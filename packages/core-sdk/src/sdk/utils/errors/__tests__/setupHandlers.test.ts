/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { setupErrorHandlers } from '../setupHandlers.js';

describe('setupErrorHandlers', () => {
  it('does nothing when window is undefined (Node)', () => {
    expect(() => setupErrorHandlers()).not.toThrow();
  });

  it('registers error listener that sends error via __ExtensionHostPostMessage when error event fires', () => {
    const mockPostMessage = jest.fn();
    const listeners: { type: string; handler: (e: ErrorEvent) => void }[] = [];
    const mockWindow = {
      __ExtensionHostPostMessage: mockPostMessage,
      addEventListener: (type: string, handler: (e: ErrorEvent) => void) => {
        listeners.push({ type, handler });
      },
    };

    const originalWindow = (global as unknown as { window?: unknown }).window;
    (global as unknown as { window: unknown }).window = mockWindow;

    try {
      setupErrorHandlers();

      const errorListener = listeners.find((l) => l.type === 'error');
      expect(errorListener).toBeDefined();

      const mockEvent = {
        message: 'Uncaught Error',
        error: new Error('Uncaught Error'),
        lineno: 10,
        colno: 5,
        filename: 'http://example.com/app.js',
      } as ErrorEvent;

      errorListener!.handler(mockEvent);

      expect(mockPostMessage).toHaveBeenCalledTimes(1);
      const [msg] = mockPostMessage.mock.calls[0];
      expect(msg.payload).toMatchObject({
        message: 'Uncaught Error',
        context: { lineno: 10, colno: 5, filename: 'http://example.com/app.js' },
      });
    } finally {
      (global as unknown as { window?: unknown }).window = originalWindow;
    }
  });

  it('registers unhandledrejection listener that sends error via __ExtensionHostPostMessage', () => {
    const mockPostMessage = jest.fn();
    const listeners: { type: string; handler: (e: PromiseRejectionEvent) => void }[] = [];
    const mockWindow = {
      __ExtensionHostPostMessage: mockPostMessage,
      addEventListener: (type: string, handler: (e: PromiseRejectionEvent) => void) => {
        listeners.push({ type, handler });
      },
    };

    const originalWindow = (global as unknown as { window?: unknown }).window;
    (global as unknown as { window: unknown }).window = mockWindow;

    try {
      setupErrorHandlers();

      const rejectionListener = listeners.find((l) => l.type === 'unhandledrejection');
      expect(rejectionListener).toBeDefined();

      const err = new Error('Promise rejected');
      rejectionListener!.handler({ reason: err } as PromiseRejectionEvent);

      expect(mockPostMessage).toHaveBeenCalledTimes(1);
      const [msg] = mockPostMessage.mock.calls[0];
      expect(msg.payload.message).toBe('Error: Promise rejected');
      expect(msg.payload.stackTrace).toBe(err.stack);
    } finally {
      (global as unknown as { window?: unknown }).window = originalWindow;
    }
  });
});
