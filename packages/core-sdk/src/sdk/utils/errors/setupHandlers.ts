/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Setup global error handlers for webview
 * Call once at app start (e.g. first line in main.tsx) to capture uncaught errors and unhandled promise rejections
 */

import { ErrorBuilder } from './ErrorBuilder.js';
import { ErrorCategory } from '../../contracts/types/PluginError.js';

/**
 * Setup global error handlers for uncaught errors and unhandled promise rejections
 * Call once at React app start
 */
export function setupErrorHandlers(): void {
  if (typeof window === 'undefined') {
    return;
  }

  window.addEventListener('error', (event: ErrorEvent) => {
    const error = event.error as Error | undefined;
    ErrorBuilder.create()
      .category(ErrorCategory.Runtime)
      .message(event.message || 'An error occurred')
      .stackTrace(error?.stack)
      .context({
        lineno: event.lineno,
        colno: event.colno,
        filename: event.filename,
      })
      .send();
  });

  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    const reason = event.reason as unknown;
    let message: string;
    if (reason instanceof Error) {
      message = reason.message;
    } else if (reason !== null && reason !== undefined && typeof reason === 'object') {
      try {
        message = JSON.stringify(reason);
      } catch {
        message = String(reason);
      }
    } else {
      message =
        reason !== null && reason !== undefined ? String(reason) : 'Unhandled promise rejection';
    }
    ErrorBuilder.create()
      .category(ErrorCategory.Runtime)
      .message(message)
      .stackTrace(reason instanceof Error ? reason.stack : undefined)
      .send();
  });
}
