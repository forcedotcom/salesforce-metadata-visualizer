/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { ErrorBuilder } from '../ErrorBuilder.js';
import { ErrorCategory } from '../../../contracts/types/PluginError.js';
import { WebviewMessageType } from '../../../webviewMessageTypes.js';

describe('ErrorBuilder', () => {
  describe('build', () => {
    it('returns PluginError when category and message are set', () => {
      const error = ErrorBuilder.create()
        .category(ErrorCategory.Parsing)
        .message('Parse failed')
        .build();

      expect(error.category).toBe(ErrorCategory.Parsing);
      expect(error.message).toBe('Parse failed');
      expect(error.stackTrace).toBeUndefined();
      expect(error.context).toBeUndefined();
    });

    it('throws when category is missing', () => {
      expect(() => ErrorBuilder.create().message('msg').build()).toThrow(
        'ErrorBuilder: category is required'
      );
    });

    it('throws when message is missing', () => {
      expect(() => ErrorBuilder.create().category(ErrorCategory.Validation).build()).toThrow(
        'ErrorBuilder: message is required'
      );
    });

    it('includes stackTrace and context when set', () => {
      const error = ErrorBuilder.create()
        .category(ErrorCategory.Rendering)
        .message('Render failed')
        .stackTrace(' at foo (bar.ts:1)')
        .context({ componentStack: '...' })
        .build();

      expect(error.stackTrace).toBe(' at foo (bar.ts:1)');
      expect(error.context).toEqual({ componentStack: '...' });
    });
  });

  describe('send', () => {
    it('builds error and sends it via __ExtensionHostPostMessage when set', () => {
      const mockPostMessage = jest.fn<
        void,
        Parameters<NonNullable<Window['__ExtensionHostPostMessage']>>
      >();
      const mockWindow = {
        __ExtensionHostPostMessage: mockPostMessage,
      };

      const originalWindow = (global as unknown as { window?: unknown }).window;
      (global as unknown as { window: unknown }).window = mockWindow;

      try {
        ErrorBuilder.create()
          .category(ErrorCategory.Validation)
          .message('Validation failed')
          .send();

        expect(mockPostMessage).toHaveBeenCalledTimes(1);
        const [msg] = mockPostMessage.mock.calls[0];
        expect(msg.type).toBe(WebviewMessageType.PLUGIN_ERROR);
        expect(msg.payload).toMatchObject({
          category: ErrorCategory.Validation,
          message: 'Validation failed',
        });
      } finally {
        (global as unknown as { window?: unknown }).window = originalWindow;
      }
    });

    it('does not throw when window is undefined', () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      expect(() =>
        ErrorBuilder.create().category(ErrorCategory.Runtime).message('test').send()
      ).not.toThrow();

      consoleSpy.mockRestore();
    });
  });

  describe('fromError', () => {
    it('populates message and stack from Error instance', () => {
      const err = new Error('Something broke');
      err.stack = 'Error: Something broke\n    at foo (bar.ts:10:1)';

      const builder = ErrorBuilder.fromError(ErrorCategory.Runtime, err);
      const error = builder.build();

      expect(error.message).toBe('Something broke');
      expect(error.stackTrace).toBe('Error: Something broke\n    at foo (bar.ts:10:1)');
      expect(error.category).toBe(ErrorCategory.Runtime);
    });

    it('uses String() for non-Error reason', () => {
      const builder = ErrorBuilder.fromError(ErrorCategory.Runtime, 'string reason');
      const error = builder.build();

      expect(error.message).toBe('string reason');
      expect(error.stackTrace).toBeUndefined();
    });

    it('merges additionalContext when provided', () => {
      const builder = ErrorBuilder.fromError(ErrorCategory.Parsing, new Error('Parse failed'), {
        filePath: '/path/to/file.xml',
      });
      const error = builder.build();

      expect(error.context).toEqual({ filePath: '/path/to/file.xml' });
    });
  });
});
