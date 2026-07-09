/**
 * Copyright (c) 2026, Salesforce, Inc.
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

      expect(throwingCallback).toHaveBeenCalledWith(mockError);
      expect(consoleSpy).toHaveBeenCalledWith(
        '[ErrorManager] Error in listener:',
        expect.any(Error)
      );
      consoleSpy.mockRestore();
      unsub();
    });
  });

  describe('dispose', () => {
    it('removes all listeners so subsequent reports are no-ops', () => {
      const callback = jest.fn();
      errorManager.onErrorReported(callback);
      errorManager.reportError(mockError);
      errorManager.dispose();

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

    it('same function reference subscribed multiple times has independent subscriptions', () => {
      const callback = jest.fn();

      const unsub1 = errorManager.onErrorReported(callback);
      const unsub2 = errorManager.onErrorReported(callback);

      errorManager.reportError(mockError);

      // Each subscription has independent identity, so the callback fires once per registration
      expect(callback).toHaveBeenCalledTimes(2);

      // First unsubscribe only removes the first registration
      unsub1();

      errorManager.reportError({
        category: ErrorCategory.Runtime,
        message: 'second error',
      });

      // Second registration still active: 2 (first error) + 1 (second error)
      expect(callback).toHaveBeenCalledTimes(3);

      // Second unsubscribe removes the remaining registration
      unsub2();

      errorManager.reportError({
        category: ErrorCategory.Runtime,
        message: 'third error',
      });

      // No registrations left, count unchanged
      expect(callback).toHaveBeenCalledTimes(3);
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

  describe('invocationId filtering', () => {
    it('routes errors to filtered listeners with matching invocationId', () => {
      const filteredCallback = jest.fn();
      const unsub = errorManager.onErrorReported(filteredCallback, { invocationId: 'req-A' });

      errorManager.reportError(mockError, 'req-A');

      expect(filteredCallback).toHaveBeenCalledWith(mockError);
      unsub();
    });

    it('does not invoke filtered listener when invocationId differs', () => {
      const filteredCallback = jest.fn();
      const unsub = errorManager.onErrorReported(filteredCallback, { invocationId: 'req-A' });

      errorManager.reportError(mockError, 'req-B');

      expect(filteredCallback).not.toHaveBeenCalled();
      unsub();
    });

    it('does not invoke filtered listener when reportError omits invocationId', () => {
      const filteredCallback = jest.fn();
      const unsub = errorManager.onErrorReported(filteredCallback, { invocationId: 'req-A' });

      errorManager.reportError(mockError);

      expect(filteredCallback).not.toHaveBeenCalled();
      unsub();
    });

    it('unfiltered listener receives errors regardless of invocationId', () => {
      const unfilteredCallback = jest.fn();
      const unsub = errorManager.onErrorReported(unfilteredCallback);

      errorManager.reportError(mockError, 'req-A');
      errorManager.reportError(mockError, 'req-B');
      errorManager.reportError(mockError);

      expect(unfilteredCallback).toHaveBeenCalledTimes(3);
      unsub();
    });

    it('isolates concurrent invocations: each filtered listener only sees its own error', () => {
      const capturedA: PluginError[] = [];
      const capturedB: PluginError[] = [];

      const unsubA = errorManager.onErrorReported((err) => capturedA.push(err), {
        invocationId: 'req-A',
      });
      const unsubB = errorManager.onErrorReported((err) => capturedB.push(err), {
        invocationId: 'req-B',
      });

      const errorA: PluginError = { category: ErrorCategory.Parsing, message: 'A failed' };
      const errorB: PluginError = { category: ErrorCategory.Runtime, message: 'B failed' };

      errorManager.reportError(errorA, 'req-A');
      errorManager.reportError(errorB, 'req-B');

      expect(capturedA).toEqual([errorA]);
      expect(capturedB).toEqual([errorB]);

      unsubA();
      unsubB();
    });

    it('mixed listeners: unfiltered sees everything, filtered sees only matches', () => {
      const unfiltered = jest.fn();
      const filteredA = jest.fn();

      const unsubAll = errorManager.onErrorReported(unfiltered);
      const unsubA = errorManager.onErrorReported(filteredA, { invocationId: 'req-A' });

      errorManager.reportError(mockError, 'req-A');
      errorManager.reportError(mockError, 'req-B');

      expect(unfiltered).toHaveBeenCalledTimes(2);
      expect(filteredA).toHaveBeenCalledTimes(1);

      unsubAll();
      unsubA();
    });
  });
});
