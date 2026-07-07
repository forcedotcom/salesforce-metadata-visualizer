/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Pure HTML transforms that prepare a plugin's `index.html` for delivery to
 * an iframe under a host's URL prefixes. No I/O. No host imports.
 *
 * The three transforms are applied by `WebVisualizationEngine.getPluginIndexHtml`
 * in this order:
 *   1. rewriteDistPlaceholders  — turn `@dist/...` into URLs under the
 *      consumer's `platformAssetBaseUrl` (the platform CSS specifically).
 *   2. rewritePluginAssetUrls   — turn the plugin's relative asset URLs
 *      (`./assets/index-abc.js`, `./fonts/x.woff2`, etc.) into absolute
 *      URLs under `pluginUiBaseUrl`.
 *   3. injectBootstrap          — splice the host bridge's bootstrap
 *      `<script>` into the document so plugins can postMessage to host.
 */

/**
 * Inject the host-bridge bootstrap `<script>` into the document. Tries
 * `</head>` first, falls back to `</body>`, and prepends if neither exists.
 */
export function injectBootstrap(html: string, scriptTag: string): string {
  if (html.includes('</head>')) {
    return html.replace('</head>', `${scriptTag}\n</head>`);
  }
  if (html.includes('</body>')) {
    return html.replace('</body>', `${scriptTag}\n</body>`);
  }
  return `${scriptTag}\n${html}`;
}

/**
 * Rewrite `@dist/` placeholders in the plugin's HTML to URLs under the
 * consumer's platform-asset base URL. Plugins emit `<link href="@dist/design-system/platform.css">`
 * as a host-portable indirection. The web adapter resolves it to
 * `<base>/design-system/platform.css`, where `<base>` is the consumer-supplied
 * `platformAssetBaseUrl`.
 */
export function rewriteDistPlaceholders(html: string, platformAssetBaseUrl: string): string {
  const base = stripTrailingSlash(platformAssetBaseUrl);
  return html.replace(/@dist\//g, `${base}/`);
}

/**
 * Rewrite the plugin's RELATIVE asset URLs to absolute URLs under
 * `pluginUiBaseUrl`. Today, plugin builds emit:
 *
 *   <script type="module" crossorigin src="./assets/index-abc.js"></script>
 *   <link rel="stylesheet" crossorigin href="./assets/index-abc.css">
 *
 * They may also emit `./fonts/...`, `./images/...`, or other relative
 * paths in the future. We rewrite ANY relative path on `<script src>`
 * and `<link href>` (i.e., starts with `./` or `assets/`-style without
 * leading slash) to `<base>/<original>`.
 *
 * The "assets/" path segment lives only in this file. The consumer's
 * route handlers never see it.
 */
export function rewritePluginAssetUrls(html: string, pluginUiBaseUrl: string): string {
  const base = stripTrailingSlash(pluginUiBaseUrl);

  // Match <script ... src="..."> and <link ... href="..."> attributes.
  // We rewrite only paths that look relative; we leave absolute URLs and
  // already-absolute paths alone. The trailing closing-quote is included
  // in the replacement, so we don't need a separate capture for it.
  const rewrite = (match: string, prefix: string, quote: string, url: string): string => {
    if (isAbsoluteOrRooted(url)) {
      return match;
    }
    const cleaned = url.startsWith('./') ? url.slice(2) : url;
    return `${prefix}${quote}${base}/${cleaned}${quote}`;
  };

  // Process <script src="..."> tags.
  html = html.replace(
    /(<script\b[^>]*?\bsrc=)(["'])([^"']+)\2/gi,
    (m: string, p: string, q: string, u: string) => rewrite(m, p, q, u)
  );

  // Process <link href="..."> tags.
  html = html.replace(
    /(<link\b[^>]*?\bhref=)(["'])([^"']+)\2/gi,
    (m: string, p: string, q: string, u: string) => rewrite(m, p, q, u)
  );

  return html;
}

function isAbsoluteOrRooted(url: string): boolean {
  // http(s)://, //cdn..., data:, blob:, /already-rooted
  return /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('//') || url.startsWith('/');
}

function stripTrailingSlash(s: string): string {
  return s.endsWith('/') ? s.slice(0, -1) : s;
}
