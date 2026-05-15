/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Caller-supplied URL prefixes — the only routing-shaped facts the package
 * needs from the consumer.
 *
 * The package owns every URL segment that lives BELOW these prefixes;
 * consumers must not encode plugin-internal layout (e.g. `assets/`,
 * `fonts/`) in any URL they hand the package. The opaque wildcard route
 * pattern in §5 of the README shows the expected consumer shape.
 *
 * ## Reverse Proxy & Path Prefix Support
 *
 * **IMPORTANT:** If your service is behind a reverse proxy with a path prefix
 * (e.g., `/app-studio` or `/tools`), use relative URLs that work from the
 * iframe's perspective:
 *
 * ```typescript
 * // ✅ Good: Relative URLs (work behind any proxy)
 * engine.getPluginIndexHtml(pluginId, {
 *   platformAssetBaseUrl: '../platform',
 *   pluginUiBaseUrl: '.'
 * });
 *
 * // ❌ Bad: Absolute paths (breaks if proxy rewrites path)
 * engine.getPluginIndexHtml(pluginId, {
 *   platformAssetBaseUrl: '/visualizer/platform',
 *   pluginUiBaseUrl: `/visualizer/ui/${pluginId}`
 * });
 * ```
 *
 * Relative URLs resolve relative to the iframe's location, so they
 * automatically work regardless of what path prefix the proxy adds.
 *
 * ## Default Behavior
 *
 * If you omit these options, the adapter uses URLs that work
 * for most browser-platform hosts:
 * - `platformAssetBaseUrl`: `'../../platform'`
 * - `pluginUiBaseUrl`: `'/ui/' + pluginId`
 *
 * Override these only if your routing structure differs from the standard
 * pattern (plugin UI at `/ui/:pluginId`, platform at `/platform`).
 */
export interface HtmlOptions {
  /**
   * Base URL where the consumer serves the platform CSS (single file).
   *
   * **Default:** `'../../platform'` (relative URL)
   *
   * Example absolute path: `"/v1/projects/abc/visualizer/platform"` — consumer routes
   * `<base>/design-system/platform.css` to `engine.getDesignSystemCss()`.
   *
   * **Reverse proxy users:** Use relative URLs to avoid
   * path prefix issues. See interface docs above for details.
   */
  readonly platformAssetBaseUrl?: string;

  /**
   * Base URL where the consumer serves THIS plugin's UI bundle.
   *
   * **Default:** `'/ui/' + pluginId` (e.g., '/ui/flexipage')
   *
   * Example absolute path: `"/v1/projects/abc/visualizer/ui/schema"` — consumer routes
   * `<base>/*` to `engine.getPluginAsset(pluginId, *)`. The package emits
   * asset URLs underneath this base; the consumer forwards whatever
   * wildcard arrives, opaque, back to the package.
   *
   * **Reverse proxy users:** Use relative URLs to avoid path
   * prefix issues. See interface docs above for details.
   */
  readonly pluginUiBaseUrl?: string;
}
