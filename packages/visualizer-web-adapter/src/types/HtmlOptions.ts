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
 */
export interface HtmlOptions {
  /**
   * Base URL where the consumer serves the platform CSS (single file).
   *
   * Example: `"/v1/projects/abc/visualizer/platform"` — consumer routes
   * `<base>/design-system/platform.css` to `engine.getDesignSystemCss()`.
   */
  readonly platformAssetBaseUrl: string;

  /**
   * Base URL where the consumer serves THIS plugin's UI bundle.
   *
   * Example: `"/v1/projects/abc/visualizer/ui/schema"` — consumer routes
   * `<base>/*` to `engine.getPluginAsset(pluginId, *)`. The package emits
   * asset URLs underneath this base; the consumer forwards whatever
   * wildcard arrives, opaque, back to the package.
   */
  readonly pluginUiBaseUrl: string;
}
