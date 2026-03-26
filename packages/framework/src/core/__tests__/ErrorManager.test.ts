/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { ErrorManager } from '../ErrorManager.js';
import { ErrorCategory, type PluginError } from '@salesforce/metadata-core-sdk';

describe('ErrorManager', () => {
  let errorManager: ErrorManager;

  const mockError: PluginError = {
    category: ErrorCategory.Parsing,
    message: 'Failed to parse metadata',
    pluginId: 'test-plugin',
  };

  beforeEach(() => {
    errorManager = new ErrorManager();
  });

  describe('reportError', () => {
    it('stores the error', () => {
      errorManager.reportError(mockError);
      expect(errorManager.getError()).toBe(mockError);
    });

    it('calls the onErrorReported callback', () => {
      const callback = jest.fn();
      errorManager.setOnErrorReported(callback);
      errorManager.reportError(mockError);
      expect(callback).toHaveBeenCalledWith(mockError);
    });

    it('catches and logs if callback throws', () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
      const throwingCallback = jest.fn(() => {
        throw new Error('callback failure');
      });
      errorManager.setOnErrorReported(throwingCallback);
      errorManager.reportError(mockError);

      expect(errorManager.getError()).toBe(mockError);
      expect(consoleSpy).toHaveBeenCalledWith(
        '[ErrorManager] Error in callback:',
        expect.any(Error)
      );
      consoleSpy.mockRestore();
    });
  });

  describe('clearError', () => {
    it('sets error to null', () => {
      errorManager.reportError(mockError);
      errorManager.clearError();
      expect(errorManager.getError()).toBeNull();
    });
  });

  describe('getError', () => {
    it('returns null when no error is reported', () => {
      expect(errorManager.getError()).toBeNull();
    });

    it('returns the current error', () => {
      errorManager.reportError(mockError);
      expect(errorManager.getError()).toBe(mockError);
    });
  });

  describe('setOnErrorReported', () => {
    it('registers a callback', () => {
      const callback = jest.fn();
      errorManager.setOnErrorReported(callback);
      errorManager.reportError(mockError);
      expect(callback).toHaveBeenCalledTimes(1);
    });

    it('clears callback when passed undefined', () => {
      const callback = jest.fn();
      errorManager.setOnErrorReported(callback);
      errorManager.setOnErrorReported(undefined);
      errorManager.reportError(mockError);
      expect(callback).not.toHaveBeenCalled();
    });
  });

  describe('dispose', () => {
    it('clears error and callback', () => {
      const callback = jest.fn();
      errorManager.setOnErrorReported(callback);
      errorManager.reportError(mockError);
      errorManager.dispose();

      expect(errorManager.getError()).toBeNull();
      errorManager.reportError({
        category: ErrorCategory.Runtime,
        message: 'after dispose',
      });
      expect(callback).toHaveBeenCalledTimes(1); // only the first call
    });
  });
});
