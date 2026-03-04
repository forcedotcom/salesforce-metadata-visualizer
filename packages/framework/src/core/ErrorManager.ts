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

  /** Optional single callback invoked when an error is reported */
  private onErrorReported?: (error: PluginError) => void;

  /**
   * Report a new error to the error manager.
   * Overwrites any previous error and notifies the registered callback.
   *
   * @param error - The structured error object to report
   */
  reportError(error: PluginError): void {
    this.error = error;
    try {
      this.onErrorReported?.(error);
    } catch (err) {
      console.error('[ErrorManager] Error in callback:', err);
    }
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
   * Set the single callback invoked when an error is reported.
   * Pass undefined to clear the callback (e.g. on dispose).
   *
   * @param callback - Callback to invoke on reportError, or undefined to clear
   */
  setOnErrorReported(callback: ((error: PluginError) => void) | undefined): void {
    this.onErrorReported = callback;
  }

  /**
   * Dispose the error manager and clean up resources
   *
   * Clears the current error and the registered callback.
   */
  dispose(): void {
    this.error = null;
    this.onErrorReported = undefined;
  }
}
