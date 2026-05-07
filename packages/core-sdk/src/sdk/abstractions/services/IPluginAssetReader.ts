/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Plugin-asset retrieval contract.
 *
 * Plugin React build assets are framework-managed: they ship with adapters
 * (bundled at build time, like the VS Code extension's VSIX or the web
 * adapter's `dist/`) and are trusted, immutable, and identical for every
 * host. Hosts never supply paths into this domain.
 *
 * Each adapter ships its own implementation. The interface here gives the
 * framework or future tooling a uniform way to talk about plugin asset
 * retrieval without knowing how a particular host bundles or serves them.
 *
 * Distinct from `IFileSystem`, which is for user-project files supplied by
 * the host. Plugin assets and project files are two separate filesystem
 * domains: project files are multi-tenant, untrusted, validated at the host
 * boundary; plugin assets are single-source, trusted, frozen at build time.
 */
export interface IPluginAssetReader {
  /**
   * Returns the plugin's index.html content.
   *
   * @throws when `pluginId` does not exist in the bundled plugin set.
   */
  readPluginIndexHtml(pluginId: string): Promise<string>;

  /**
   * Returns the bytes of an asset relative to the plugin's UI root.
   *
   * `relativePath` is the verbatim path from inside the plugin's HTML — the
   * caller never normalizes it. Examples:
   *   - `"assets/index-abc.js"`
   *   - `"assets/index-abc.css"`
   *
   * @throws when the asset does not exist.
   */
  readPluginAsset(pluginId: string, relativePath: string): Promise<Uint8Array>;

  /**
   * Returns the design-system CSS bytes shipped by the framework. The
   * specific filename and on-disk location are implementation details of
   * each adapter.
   */
  readDesignSystemCss(): Promise<string>;
}
