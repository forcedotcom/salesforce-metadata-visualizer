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
 * - Event-based error notifications for UI updates (supports multiple subscribers)
 * - Error lifecycle management (clear, dispose)
 *
 * The ErrorManager is platform-agnostic and serves as the single source of truth
 * for the current error in the visualization framework.
 */
export class ErrorManager {
  /** Current error (one at a time; new report overwrites) */
  private error: PluginError | null = null;

  /** Set of callbacks invoked when an error is reported */
  private errorListeners: Set<(error: PluginError) => void> = new Set();

  /**
   * Report a new error to the error manager.
   * Overwrites any previous error and notifies ALL registered listeners.
   *
   * @param error - The structured error object to report
   */
  reportError(error: PluginError): void {
    this.error = error;

    // Notify all listeners
    this.errorListeners.forEach((listener) => {
      try {
        listener(error);
      } catch (err) {
        console.error('[ErrorManager] Error in listener:', err);
      }
    });
  }

  /**
   * Clear the current error
   */
  clearError(): void {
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
   * Subscribe to error events. Returns an unsubscribe function.
   *
   * This method supports multiple concurrent subscribers, making it safe
   * for concurrent visualization requests in platform adapters like the
   * web adapter.
   *
   * @param callback - Callback to invoke when an error is reported
   * @returns Function to unsubscribe this listener
   *
   * @example
   * ```typescript
   * const unsubscribe = errorManager.onErrorReported((err) => {
   *   console.log('Got error:', err);
   * });
   * // Later...
   * unsubscribe(); // Clean up
   * ```
   */
  onErrorReported(callback: (error: PluginError) => void): () => void {
    this.errorListeners.add(callback);

    // Return function to unsubscribe
    return () => {
      this.errorListeners.delete(callback);
    };
  }

  /**
   * Dispose the error manager and clean up resources
   *
   * Clears the current error and all registered listeners.
   */
  dispose(): void {
    this.error = null;
    this.errorListeners.clear();
  }
}
