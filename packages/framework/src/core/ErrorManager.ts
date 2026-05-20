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
 * Subscription options for {@link ErrorManager.onErrorReported}.
 *
 * When `invocationId` is provided, the listener is only invoked for errors
 * reported with the same `invocationId`. This enables per-call isolation in
 * concurrent contexts (e.g. multiple HTTP requests sharing one ErrorManager).
 *
 * When omitted, the listener receives every reported error — the existing
 * single-subscriber model used by the VS Code adapter.
 */
export interface ErrorListenerOptions {
  invocationId?: string;
}

interface ErrorListenerEntry {
  callback: ErrorListener;
  invocationId?: string;
}

/**
 * Central error management service for the visualization framework
 *
 * Pure event bus: errors are dispatched to subscribed listeners and not stored.
 * Listeners can opt into per-invocation filtering for concurrent-safe capture
 * (used by the web adapter to isolate errors across overlapping HTTP requests).
 *
 * The ErrorManager is platform-agnostic.
 */
export class ErrorManager {
  /** Set of listener entries invoked when an error is reported */
  private errorListeners: Set<ErrorListenerEntry> = new Set();

  /**
   * Dispatch an error to subscribed listeners.
   *
   * Listeners that registered with an `invocationId` filter are only invoked
   * when `invocationId` matches. Unfiltered listeners receive every error.
   *
   * @param error - The structured error object to report
   * @param invocationId - Optional invocation ID for routing to filtered listeners
   */
  reportError(error: PluginError, invocationId?: string): void {
    // Notify matching listeners. Unfiltered listeners always run.
    this.errorListeners.forEach((entry) => {
      if (entry.invocationId !== undefined && entry.invocationId !== invocationId) {
        return;
      }
      try {
        entry.callback(error);
      } catch (err) {
        console.error('[ErrorManager] Error in listener:', err);
      }
    });
  }

  /**
   * Subscribe to error events. Returns an unsubscribe function.
   *
   * Multiple subscribers are supported. When `options.invocationId` is provided,
   * the listener is only invoked for errors reported with the same id (used by
   * the web adapter to isolate errors per concurrent request). When omitted,
   * the listener receives every reported error.
   *
   * @param callback - Callback to invoke when an error is reported
   * @param options - Optional subscription options (invocationId filter)
   * @returns Function to unsubscribe this listener
   *
   * @example
   * ```typescript
   * // Unfiltered: receives all errors
   * const unsubscribe = errorManager.onErrorReported((err) => {
   *   console.log('Got error:', err);
   * });
   *
   * // Filtered: only errors from a specific invocation
   * const id = randomUUID();
   * const unsubscribe = errorManager.onErrorReported(
   *   (err) => { captured = err; },
   *   { invocationId: id }
   * );
   * ```
   */
  onErrorReported(callback: ErrorListener, options?: ErrorListenerOptions): () => void {
    const entry: ErrorListenerEntry = { callback, invocationId: options?.invocationId };
    this.errorListeners.add(entry);

    // Return function to unsubscribe
    return () => {
      this.errorListeners.delete(entry);
    };
  }

  /**
   * Dispose the error manager and clean up resources.
   * Removes all registered listeners.
   */
  dispose(): void {
    this.errorListeners.clear();
  }
}
