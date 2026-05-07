/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type {
  IFileSystem,
  ILogger,
  IPluginAssetReader,
  ITelemetry,
} from '@salesforce/metadata-core-sdk';
import type { IHostBridge } from '../bridge/IHostBridge.js';

/**
 * Options accepted by `createWebVisualizationEngine`.
 *
 * Required:
 *   - `fileSystem`: the host's IFileSystem implementation, scoped to the
 *     user project the request is for.
 *
 * Optional (have sensible defaults):
 *   - `logger`, `telemetry`, `pluginSettings`: standard platform context bits.
 *   - `hostBridge`: defaults to BrowserIframeHostBridge.
 *   - `pluginAssetReader`: defaults to BundledPluginAssetReader. Hosts only
 *     override this for tests; production hosts use the default.
 */
export interface WebAdapterOptions {
  readonly fileSystem: IFileSystem;
  readonly logger?: ILogger;
  readonly telemetry?: ITelemetry;
  readonly pluginSettings?: Record<string, unknown>;
  readonly hostBridge?: IHostBridge;
  readonly pluginAssetReader?: IPluginAssetReader;
}
