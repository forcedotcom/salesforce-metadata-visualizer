/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Thrown when the requested pluginId is not registered in the bundled set.
 * Maps to HTTP 404.
 */
export class PluginNotFoundError extends Error {
  constructor(pluginId: string) {
    super(`Plugin not found: ${pluginId}`);
    this.name = 'PluginNotFoundError';
  }
}

/**
 * Thrown when a file name doesn't match any registered plugin's filePatterns.
 * The host typically maps this to HTTP 415 (Unsupported Media Type) or 404.
 */
export class UnknownFileTypeError extends Error {
  constructor(fileName: string) {
    super(`No registered plugin handles file: ${fileName}`);
    this.name = 'UnknownFileTypeError';
  }
}

/**
 * Thrown when a plugin asset (JS, CSS, font, etc.) requested by the
 * plugin's HTML doesn't exist in the bundled `dist/`. Maps to HTTP 404.
 */
export class AssetNotFoundError extends Error {
  constructor(pluginId: string, relativePath: string) {
    super(`Plugin asset not found: ${pluginId}/${relativePath}`);
    this.name = 'AssetNotFoundError';
  }
}
