/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

/**
 * Message from webview to extension
 *
 * Used for communication between webview UI and the extension.
 */
export interface WebviewMessage {
  /** Command identifier */
  command: string;

  /** Optional payload data */
  payload?: any;
}
