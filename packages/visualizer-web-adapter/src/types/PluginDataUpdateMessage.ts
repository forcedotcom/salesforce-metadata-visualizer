/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Message structure for plugin data updates.
 * Posted to the plugin iframe when metadata is re-parsed.
 * Plugins listening via onDataUpdate() in HostCommunicationUtils will receive this.
 */
export interface PluginDataUpdateMessage {
  type: string;
  payload: {
    data: unknown;
    context: {
      filePath: string;
      fileName: string;
    };
    fileId: string;
  };
}
