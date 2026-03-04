/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { PluginError } from '@salesforce/metadata-core-sdk';

/**
 * Error event listener callback type
 */
export type ErrorListener = (error: PluginError) => void;

/**
 * Central error management service for the visualization framework
 *
 * This service provides:
 * - Single current error storage
 * - Error retrieval
 * - Event-based error notifications for UI updates
 * - Error lifecycle management (clear, dispose)
 *
 * The ErrorManager is platform-agnostic and serves as the single source of truth
 * for the current error in the visualization framework.
 */
export class ErrorManager {
  /** Current error (one at a time; new report overwrites) */
  private error: PluginError | null = null;

  /** Set of error event listeners */
  private listeners: Set<ErrorListener> = new Set();

  /**
   * Report a new error to the error manager.
   * Overwrites any previous error and notifies listeners.
   *
   * @param error - The structured error object to report
   */
  reportError(error: PluginError): void {
    this.error = error;
    this.notifyListeners(error);
  }

  /**
   * Clear the current error
   */
  clearErrors(): void {
    this.error = null;
  }

  /**
   * Retrieve the current error
   *
   * @returns The current plugin error, or null if none
   */
  getError(): PluginError | null {
    return this.error;
  }

  /**
   * Check if there is an error
   *
   * @returns True if there is an error, false otherwise
   */
  hasErrors(): boolean {
    return this.error !== null;
  }

  /**
   * Register a listener for error events
   *
   * The listener will be called whenever a new error is reported.
   *
   * @param listener - Callback function to be called when an error is reported
   * @returns Unsubscribe function to remove the listener
   *
   * @example
   * ```typescript
   * const unsubscribe = errorManager.onError((error) => {
   *   console.log('New error:', error);
   * });
   *
   * // Later, to stop listening:
   * unsubscribe();
   * ```
   */
  onError(listener: ErrorListener): () => void {
    this.listeners.add(listener);

    // Return unsubscribe function
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Notify all registered listeners about a new error
   *
   * @private
   */
  private notifyListeners(error: PluginError): void {
    this.listeners.forEach((listener) => {
      try {
        listener(error);
      } catch (err) {
        console.error('[ErrorManager] Error in listener:', err);
      }
    });
  }

  /**
   * Dispose the error manager and clean up resources
   *
   * Clears the current error and removes all listeners.
   */
  dispose(): void {
    this.error = null;
    this.listeners.clear();
  }
}
