/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { REACT_UI_DIR_NAME } from '@salesforce/metadata-core-sdk';
import {
  designSystemCssFileName,
  type DesignSystemTheme,
} from '@salesforce/metadata-core-sdk/design-system';
import { AssetNotFoundError, PluginNotFoundError } from '../errors/index.js';

/**
 * Plugin asset reader for the web adapter.
 *
 * Reads plugin React builds and the platform CSS from a bundled `dist/`
 * directory, populated by `scripts/copy-plugin-assets.mjs` at build time.
 * The adapter has zero runtime dependency on `@salesforce/metadata-plugins`
 * — this reader only touches paths under its constructor-provided
 * `bundledRoot`.
 *
 * Layout under `bundledRoot`:
 *   <root>/plugins/<pluginId>/ui/index.html
 *   <root>/plugins/<pluginId>/ui/assets/...
 *   <root>/design-system/platform.css
 */
export class BundledPluginAssetReader {
  private readonly bundledRoot: string;

  /**
   * @param bundledRoot Absolute path to the directory containing the
   *   `plugins/` and `design-system/` subdirs. The factory in
   *   `createWebVisualizationEngine` resolves this to the package's own
   *   `dist/` at runtime; tests pass a tempdir.
   */
  constructor(bundledRoot: string) {
    this.bundledRoot = bundledRoot;
  }

  async readPluginIndexHtml(pluginId: string): Promise<string> {
    const indexPath = path.join(
      this.bundledRoot,
      'plugins',
      pluginId,
      REACT_UI_DIR_NAME,
      'index.html'
    );
    try {
      return await fs.readFile(indexPath, 'utf-8');
    } catch (err) {
      throw mapEnoent(err, () => new PluginNotFoundError(pluginId));
    }
  }

  async readPluginAsset(pluginId: string, relativePath: string): Promise<Uint8Array> {
    const assetPath = path.join(
      this.bundledRoot,
      'plugins',
      pluginId,
      REACT_UI_DIR_NAME,
      relativePath
    );
    try {
      return await fs.readFile(assetPath);
    } catch (err) {
      throw mapEnoent(err, () => new AssetNotFoundError(pluginId, relativePath));
    }
  }

  async readDesignSystemCss(theme?: DesignSystemTheme): Promise<string> {
    // Default (no theme) resolves to platform.css (the dark-fallback sheet);
    // a named theme resolves to its composed sheet (e.g. light-design-system.css).
    const fileName = designSystemCssFileName(theme);
    const cssPath = path.join(this.bundledRoot, 'design-system', fileName);
    try {
      return await fs.readFile(cssPath, 'utf-8');
    } catch (err) {
      throw mapEnoent(
        err,
        () =>
          new Error(
            `Platform CSS for theme '${theme ?? 'default'}' not found in bundled dist (looked at ${cssPath})`
          )
      );
    }
  }
}

function mapEnoent(err: unknown, build: () => Error): Error {
  // We avoid `instanceof Error` here because cross-realm errors (e.g. errors
  // thrown by node:fs/promises and observed by a CommonJS-compiled test) can
  // fail the prototype check even though they are functionally Error objects.
  // Duck-type on `code` and gracefully wrap anything else.
  const code = (err as NodeJS.ErrnoException | null)?.code;
  if (code === 'ENOENT') {
    return build();
  }
  if (err && typeof err === 'object' && 'message' in err) {
    return err as Error;
  }
  return new Error(String(err));
}
