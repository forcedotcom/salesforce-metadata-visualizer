/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { IFileSystem, ITelemetry } from '@salesforce/metadata-core-sdk';
/**
 * Options accepted by `createWebVisualizationEngine`.
 *
 * Required:
 *   - `fileSystem`: the host's IFileSystem implementation, scoped to the
 *     user project the request is for.
 *
 * Optional:
 *   - `telemetry`: telemetry integration for tracking usage and errors.
 */
export interface WebAdapterOptions {
  readonly fileSystem: IFileSystem;
  readonly telemetry?: ITelemetry;
  /**
   * Optional plugin configuration forwarded to the framework's
   * `IPlatformContext.pluginSettings`. All payload-only plugins are enabled
   * by default (`payloadPlugins: ['*']`); override `payloadPlugins` with a
   * list of plugin ids, or `[]`, to restrict them.
   */
  readonly pluginSettings?: Record<string, unknown>;
}
