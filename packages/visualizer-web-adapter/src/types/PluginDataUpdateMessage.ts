/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { WebviewMessageType, PluginDataResponse } from '@salesforce/metadata-core-sdk';

/**
 * Message structure for plugin data updates.
 * Posted to the plugin iframe when metadata is re-parsed.
 * Plugins listening via onDataUpdate() in HostCommunicationUtils will receive this.
 *
 * - `type` is the literal `'PLUGIN_DATA_UPDATE'` so consumers can narrow on it in
 *   a discriminated-union switch and get a compile-time guarantee.
 * - `payload` reuses `PluginDataResponse<T>` from core-sdk (the same shape `getPluginData`
 *   resolves with), so plugin code can treat both initial and update payloads identically.
 * - `T` defaults to `unknown` to preserve backward compatibility while giving callers
 *   that know their plugin's data shape a path to type-safety: `PluginDataUpdateMessage<MyData>`.
 */
export interface PluginDataUpdateMessage<T = unknown> {
  type: typeof WebviewMessageType.PLUGIN_DATA_UPDATE;
  payload: PluginDataResponse<T>;
}
