/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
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
