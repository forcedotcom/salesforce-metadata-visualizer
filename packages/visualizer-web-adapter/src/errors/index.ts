/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Internal error types thrown by the asset reader. Callers in this package
 * catch them and convert to PluginError before crossing the public boundary,
 * so these are not exported from the package entrypoint.
 */

/**
 * Thrown when the requested pluginId is not registered in the bundled set.
 */
export class PluginNotFoundError extends Error {
  constructor(pluginId: string) {
    super(`Plugin not found: ${pluginId}`);
    this.name = 'PluginNotFoundError';
  }
}

/**
 * Thrown when a plugin asset (JS, CSS, font, etc.) requested by the
 * plugin's HTML doesn't exist in the bundled `dist/`.
 */
export class AssetNotFoundError extends Error {
  constructor(pluginId: string, relativePath: string) {
    super(`Plugin asset not found: ${pluginId}/${relativePath}`);
    this.name = 'AssetNotFoundError';
  }
}
