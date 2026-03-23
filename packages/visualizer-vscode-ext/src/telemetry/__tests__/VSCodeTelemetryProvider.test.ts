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
  TelemetrySpan: jest.fn().mockImplementation(() => ({
    end: jest.fn(),
    recordError: jest.fn(),
  })),
}));
jest.mock('../../services/CoreExtensionService');

import { TelemetrySpan } from '@salesforce/metadata-core-sdk';
import { VSCodeTelemetryProvider } from '../VSCodeTelemetryProvider';
import { CoreExtensionService } from '../../services/CoreExtensionService';

const mockTelemetryService = {
  sendCommandEvent: jest.fn(),
  sendException: jest.fn(),
  isTelemetryExtensionConfigurationEnabled: jest.fn(),
};

function silenceConsole() {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
}

beforeEach(() => {
  jest.clearAllMocks();
  (CoreExtensionService.getTelemetryService as jest.Mock).mockReturnValue(mockTelemetryService);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('VSCodeTelemetryProvider', () => {
  describe('sendEvent', () => {
    beforeEach(() => silenceConsole());

    it('merges default and call-site properties', () => {
      const provider = new VSCodeTelemetryProvider({ source: 'test' });
      provider.sendEvent('evt', { action: 'click' }, { duration: 42 });

      expect(mockTelemetryService.sendCommandEvent).toHaveBeenCalledWith(
        'evt',
        undefined,
        { source: 'test', action: 'click' },
        { duration: 42 }
      );
    });

    it('swallows errors from telemetry service', () => {
      (CoreExtensionService.getTelemetryService as jest.Mock).mockImplementation(() => {
        throw new Error('boom');
      });
      const provider = new VSCodeTelemetryProvider();
      expect(() => provider.sendEvent('evt')).not.toThrow();
    });
  });

  describe('sendException', () => {
    beforeEach(() => silenceConsole());

    it('sanitizes file paths in error messages', () => {
      const provider = new VSCodeTelemetryProvider();
      provider.sendException('err', new Error('Failed at /Users/foo/bar.ts'));

      expect(mockTelemetryService.sendException).toHaveBeenCalledWith(
        'err',
        expect.stringContaining('[path]')
      );
      expect(mockTelemetryService.sendException).toHaveBeenCalledWith(
        'err',
        expect.not.stringContaining('/Users/foo')
      );
    });

    it('sends context event when properties are provided', () => {
      const provider = new VSCodeTelemetryProvider({ base: 'val' });
      provider.sendException('err', 'oops', { extra: 'data' });

      expect(mockTelemetryService.sendCommandEvent).toHaveBeenCalledWith(
        'err.context',
        undefined,
        { base: 'val', extra: 'data' },
        undefined
      );
    });

    it('does not send context event when properties are empty', () => {
      const provider = new VSCodeTelemetryProvider();
      provider.sendException('err', 'oops', {});

      expect(mockTelemetryService.sendCommandEvent).not.toHaveBeenCalled();
    });
  });

  describe('createChild', () => {
    beforeEach(() => silenceConsole());

    it('merges parent and child default properties', () => {
      const parent = new VSCodeTelemetryProvider({ a: '1' });
      const child = parent.createChild({ b: '2' });
      child.sendEvent('evt');

      expect(mockTelemetryService.sendCommandEvent).toHaveBeenCalledWith(
        'evt',
        undefined,
        { a: '1', b: '2' },
        undefined
      );
    });
  });

  describe('isTelemetryEnabled', () => {
    beforeEach(() => silenceConsole());

    it('returns true when service reports enabled', () => {
      mockTelemetryService.isTelemetryExtensionConfigurationEnabled.mockReturnValue(true);
      const provider = new VSCodeTelemetryProvider();
      expect(provider.isTelemetryEnabled()).toBe(true);
    });

    it('returns false when service throws', () => {
      (CoreExtensionService.getTelemetryService as jest.Mock).mockImplementation(() => {
        throw new Error('not init');
      });
      const provider = new VSCodeTelemetryProvider();
      expect(provider.isTelemetryEnabled()).toBe(false);
    });
  });

  describe('startSpan', () => {
    it('returns a span with end and recordError methods', () => {
      const provider = new VSCodeTelemetryProvider();
      const span = provider.startSpan('test-span');
      expect(span).toBeDefined();
      expect(typeof span.end).toBe('function');
      expect(typeof span.recordError).toBe('function');
    });

    it('merges default and span-specific properties', () => {
      const MockedTelemetrySpan = jest.mocked(TelemetrySpan);
      MockedTelemetrySpan.mockClear();

      const provider = new VSCodeTelemetryProvider({ base: 'val' });
      provider.startSpan('op', { extra: 'prop' });

      expect(MockedTelemetrySpan).toHaveBeenCalledWith('op', provider, {
        base: 'val',
        extra: 'prop',
      });
    });
  });

  describe('withSpan', () => {
    const MockedSpan = jest.mocked(TelemetrySpan);

    beforeEach(() => MockedSpan.mockClear());

    it('returns result on success', async () => {
      const provider = new VSCodeTelemetryProvider();
      const result = await provider.withSpan('op', async () => 'ok');
      expect(result).toBe('ok');
    });

    it('calls span.end() and does not record error on success', async () => {
      const provider = new VSCodeTelemetryProvider();
      await provider.withSpan('op', async () => 'ok');

      const spanInstance = MockedSpan.mock.results[0].value;
      expect(spanInstance.end).toHaveBeenCalledTimes(1);
      expect(spanInstance.recordError).not.toHaveBeenCalled();
    });

    it('re-throws error on failure', async () => {
      const provider = new VSCodeTelemetryProvider();
      await expect(
        provider.withSpan('op', async () => {
          throw new Error('fail');
        })
      ).rejects.toThrow('fail');
    });

    it('calls span.recordError() then span.end() on failure', async () => {
      const provider = new VSCodeTelemetryProvider();
      const error = new Error('boom');

      await expect(
        provider.withSpan('op', async () => {
          throw error;
        })
      ).rejects.toThrow('boom');

      const spanInstance = MockedSpan.mock.results[0].value;
      expect(spanInstance.recordError).toHaveBeenCalledWith(error);
      expect(spanInstance.end).toHaveBeenCalledTimes(1);
    });
  });

  describe('dispose', () => {
    it('resolves without error', async () => {
      const provider = new VSCodeTelemetryProvider();
      await expect(provider.dispose()).resolves.toBeUndefined();
    });
  });
});
