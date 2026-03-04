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
} as const;

export type WebviewMessageTypeValue = (typeof WebviewMessageType)[keyof typeof WebviewMessageType];
