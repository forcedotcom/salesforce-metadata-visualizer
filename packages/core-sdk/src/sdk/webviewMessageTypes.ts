/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Message types for webview <-> extension host communication.
 * Single source of truth: used by plugin iframes (postMessage), ErrorBuilder, and extension host (message handler).
 */
export const WebviewMessageType = {
  /** Plugin reports an error to the extension (payload: PluginError) */
  PLUGIN_ERROR: 'PLUGIN_ERROR',
  /** Retry visualization after error */
  RETRY_VISUALIZATION: 'RETRY_VISUALIZATION',
  /** Copy stack trace to clipboard */
  COPY_STACK_TRACE: 'COPY_STACK_TRACE',
  /** Open settings panel */
  OPEN_SETTINGS: 'openSettings',
} as const;

export type WebviewMessageTypeValue = (typeof WebviewMessageType)[keyof typeof WebviewMessageType];

/** Set of all valid message types for whitelist validation */
export const VALID_MESSAGE_TYPES = new Set<string>(Object.values(WebviewMessageType));

/**
 * Standard message structure for webview <-> extension host communication
 */
export interface WebviewMessage {
  /** Type of message being sent */
  type: WebviewMessageTypeValue;
  /** Optional payload data (type depends on message type) */
  payload?: unknown;
}
