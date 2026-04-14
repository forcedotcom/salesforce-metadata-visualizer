/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { PluginError } from '../../contracts/types/PluginError.js';
import { ErrorCategory } from '../../contracts/types/PluginError.js';
import { WebviewMessageType } from '../../webviewMessageTypes.js';

/**
 * Fluent builder for creating structured plugin errors
 *
 * This builder provides a type-safe and intuitive way for plugins to construct
 * error objects that can be reported to the visualization framework.
 *
 * @example
 * ```typescript
 * // Build and send an error
 * ErrorBuilder.create()
 *   .category(ErrorCategory.Parsing)
 *   .message('Failed to parse field definition')
 *   .stackTrace(err.stack)
 *   .context({ fieldName: 'Account__c' })
 *   .send();
 *
 * // Build an error without sending
 * const error = ErrorBuilder.create()
 *   .category(ErrorCategory.Validation)
 *   .message('Missing required field')
 *   .build();
 * ```
 */
export class ErrorBuilder {
  private error: Partial<PluginError> = {};

  /**
   * Create a new ErrorBuilder instance
   *
   * @returns A new ErrorBuilder instance
   */
  static create(): ErrorBuilder {
    return new ErrorBuilder();
  }

  /**
   * Set the error category
   *
   * @param category - The category of the error (e.g., PARSING, VALIDATION, RENDERING)
   * @returns This builder instance for chaining
   */
  category(category: ErrorCategory): this {
    this.error.category = category;
    return this;
  }

  /**
   * Set the error message
   *
   * @param message - A human-readable error message (short and descriptive)
   * @returns This builder instance for chaining
   */
  message(message: string): this {
    this.error.message = message;
    return this;
  }

  /**
   * Set the stack trace
   *
   * @param stackTrace - The full stack trace or detailed error information
   * @returns This builder instance for chaining
   */
  stackTrace(stackTrace: string | undefined): this {
    this.error.stackTrace = stackTrace;
    return this;
  }

  /**
   * Set additional context data
   *
   * @param context - Additional metadata about the error (e.g., field names, file paths)
   * @returns This builder instance for chaining
   */
  context(context: Record<string, unknown>): this {
    this.error.context = { ...this.error.context, ...context };
    return this;
  }

  /**
   * Build the error object
   *
   * Validates that all required fields are present and returns the complete error object.
   *
   * @returns The complete PluginError object
   * @throws Error if required fields are missing
   */
  build(): PluginError {
    // Validation
    if (!this.error.category) {
      throw new Error('ErrorBuilder: category is required');
    }
    if (!this.error.message) {
      throw new Error('ErrorBuilder: message is required');
    }

    return this.error as PluginError;
  }

  /**
   * Build and send the error to the framework via postMessage to parent.
   *
   */
  send(): void {
    const error = this.build();
    if (typeof window === 'undefined') {
      console.error('[ErrorBuilder] Unable to send error (not in browser context):', error);
      return;
    }

    const hostChannel = (
      window as Window & { __hostChannel?: { postMessage?: (msg: unknown) => void } }
    ).__hostChannel;
    if (typeof hostChannel?.postMessage === 'function') {
      hostChannel.postMessage({ type: WebviewMessageType.PLUGIN_ERROR, payload: error });
      return;
    }
    if (window.parent && window.parent !== window) {
      const targetOrigin =
        typeof window.location !== 'undefined' && window.location.origin
          ? window.location.origin
          : '';
      window.parent.postMessage(
        { type: WebviewMessageType.PLUGIN_ERROR, payload: error },
        targetOrigin
      );
      return;
    }

    console.error('[ErrorBuilder] Unable to send error (no host channel):', error);
  }

  /**
   * Create an error from a caught exception
   *
   * Convenience method to quickly create an error from a caught exception.
   *
   * @param category - The error category
   * @param error - The caught error or exception
   * @param additionalContext - Optional additional context
   * @returns A new ErrorBuilder instance with error details pre-populated
   *
   * @example
   * ```typescript
   * try {
   *   // ... some operation
   * } catch (err) {
   *   ErrorBuilder.fromError(
   *     ErrorCategory.Parsing,
   *     err,
   *     { filePath: '/path/to/file.xml' }
   *   ).send();
   * }
   * ```
   */
  static fromError(
    category: ErrorCategory,
    error: unknown,
    additionalContext?: Record<string, unknown>
  ): ErrorBuilder {
    const builder = ErrorBuilder.create().category(category);

    if (error instanceof Error) {
      builder.message(error.message);
      builder.stackTrace(error.stack);
    } else {
      builder.message(String(error));
    }

    if (additionalContext) {
      builder.context(additionalContext);
    }

    return builder;
  }
}
