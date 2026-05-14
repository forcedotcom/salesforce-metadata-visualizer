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
      const unsub = errorManager.onErrorReported(callback);
      errorManager.reportError(mockError);
      expect(callback).toHaveBeenCalledWith(mockError);
      unsub();
    });

    it('catches and logs if callback throws', () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
      const throwingCallback = jest.fn(() => {
        throw new Error('callback failure');
      });
      const unsub = errorManager.onErrorReported(throwingCallback);
      errorManager.reportError(mockError);

      expect(errorManager.getError()).toBe(mockError);
      expect(consoleSpy).toHaveBeenCalledWith(
        '[ErrorManager] Error in listener:',
        expect.any(Error)
      );
      consoleSpy.mockRestore();
      unsub();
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

  describe('dispose', () => {
    it('clears error and all listeners', () => {
      const callback = jest.fn();
      const _unsub = errorManager.onErrorReported(callback);
      errorManager.reportError(mockError);
      errorManager.dispose();

      expect(errorManager.getError()).toBeNull();
      errorManager.reportError({
        category: ErrorCategory.Runtime,
        message: 'after dispose',
      });
      expect(callback).toHaveBeenCalledTimes(1); // only the first call (before dispose)
    });
  });

  describe('onErrorReported (multi-subscriber)', () => {
    it('notifies all subscribers when error is reported', () => {
      const callsA: PluginError[] = [];
      const callsB: PluginError[] = [];

      const unsubA = errorManager.onErrorReported((err) => callsA.push(err));
      const unsubB = errorManager.onErrorReported((err) => callsB.push(err));

      errorManager.reportError(mockError);

      expect(callsA).toHaveLength(1);
      expect(callsB).toHaveLength(1);
      expect(callsA[0]).toBe(mockError);
      expect(callsB[0]).toBe(mockError);

      unsubA();
      unsubB();
    });

    it('does not notify unsubscribed listeners', () => {
      let calledA = false;
      let calledB = false;

      const unsubA = errorManager.onErrorReported(() => {
        calledA = true;
      });
      const unsubB = errorManager.onErrorReported(() => {
        calledB = true;
      });

      unsubA(); // Unsubscribe A immediately

      errorManager.reportError(mockError);

      expect(calledA).toBe(false); // Not called after unsubscribe
      expect(calledB).toBe(true); // B still subscribed

      unsubB();
    });

    it('allows multiple subscriptions and independent cleanup', () => {
      const callback1 = jest.fn();
      const callback2 = jest.fn();
      const callback3 = jest.fn();

      const unsub1 = errorManager.onErrorReported(callback1);
      const unsub2 = errorManager.onErrorReported(callback2);
      const unsub3 = errorManager.onErrorReported(callback3);

      errorManager.reportError(mockError);
      expect(callback1).toHaveBeenCalledTimes(1);
      expect(callback2).toHaveBeenCalledTimes(1);
      expect(callback3).toHaveBeenCalledTimes(1);

      // Unsubscribe middle listener
      unsub2();

      const error2: PluginError = {
        category: ErrorCategory.Runtime,
        message: 'second error',
      };
      errorManager.reportError(error2);

      expect(callback1).toHaveBeenCalledTimes(2);
      expect(callback2).toHaveBeenCalledTimes(1); // Not called again
      expect(callback3).toHaveBeenCalledTimes(2);

      unsub1();
      unsub3();
    });

    it('handles subscriber throwing error without affecting other subscribers', () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
      const callback1 = jest.fn();
      const throwingCallback = jest.fn(() => {
        throw new Error('subscriber failure');
      });
      const callback3 = jest.fn();

      const unsub1 = errorManager.onErrorReported(callback1);
      const unsub2 = errorManager.onErrorReported(throwingCallback);
      const unsub3 = errorManager.onErrorReported(callback3);

      errorManager.reportError(mockError);

      expect(callback1).toHaveBeenCalledWith(mockError);
      expect(throwingCallback).toHaveBeenCalledWith(mockError);
      expect(callback3).toHaveBeenCalledWith(mockError);
      expect(consoleSpy).toHaveBeenCalledWith(
        '[ErrorManager] Error in listener:',
        expect.any(Error)
      );

      consoleSpy.mockRestore();
      unsub1();
      unsub2();
      unsub3();
    });

    it('same function reference subscribed multiple times is deduplicated', () => {
      const callback = jest.fn();

      const unsub1 = errorManager.onErrorReported(callback);
      const unsub2 = errorManager.onErrorReported(callback);

      errorManager.reportError(mockError);

      // Set semantics: same function reference is only stored once
      expect(callback).toHaveBeenCalledTimes(1);

      // First unsubscribe removes it
      unsub1();

      errorManager.reportError({
        category: ErrorCategory.Runtime,
        message: 'second error',
      });

      // Callback not called after unsubscribe
      expect(callback).toHaveBeenCalledTimes(1);

      // Second unsubscribe is a no-op (already removed)
      unsub2();
    });

    it('unsubscribe is idempotent', () => {
      const callback = jest.fn();
      const unsub = errorManager.onErrorReported(callback);

      unsub();
      unsub(); // Call twice - should not throw

      errorManager.reportError(mockError);
      expect(callback).not.toHaveBeenCalled();
    });
  });
});
