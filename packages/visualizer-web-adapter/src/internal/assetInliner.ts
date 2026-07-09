/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import type { BundledPluginAssetReader } from '../pluginAssets/BundledPluginAssetReader.js';

/**
 * Asset reader interface - the minimal contract needed for asset inlining.
 */
type AssetReader = Pick<
  BundledPluginAssetReader,
  'readPluginAsset' | 'readPluginIndexHtml' | 'readDesignSystemCss'
>;

/**
 * Inline all external assets (JS, CSS) referenced in a plugin's HTML into
 * a single self-contained HTML document. This eliminates the waterfall of
 * HTTP requests when loading a plugin in an iframe.
 *
 * Transformations:
 *  - <script src="./assets/index.js"> → <script>...inlined code...</script>
 *  - <link href="./assets/index.css"> → <style>...inlined css...</style>
 *  - Fonts/images in CSS remain as relative paths (or convert to data: URLs)
 *
 * @param html - Plugin's index.html content
 * @param pluginId - Plugin identifier for asset resolution
 * @param assetReader - Reader to fetch plugin assets
 * @param platformCss - Optional platform CSS to inline (from @dist/ references)
 * @returns HTML with all assets inlined
 */
export async function inlineAssets(
  html: string,
  pluginId: string,
  assetReader: AssetReader,
  platformCss?: string
): Promise<string> {
  // First, inline platform CSS (@dist/ references)
  if (platformCss) {
    html = inlinePlatformCss(html, platformCss);
  }

  // Inline all <script src="..."> tags
  html = await inlineScripts(html, pluginId, assetReader);

  // Inline all <link rel="stylesheet" href="..."> tags
  html = await inlineStylesheets(html, pluginId, assetReader);

  return html;
}

/**
 * Replace @dist/ link tags with inlined platform CSS.
 */
function inlinePlatformCss(html: string, platformCss: string): string {
  // Match: <link ... href="@dist/design-system/platform.css" ...>
  const linkPattern = /<link\b[^>]*?\bhref=["']@dist\/[^"']*["'][^>]*?>/gi;

  return html.replace(linkPattern, () => {
    return `<style data-source="platform-css">\n${escapeForStyleTag(platformCss)}\n</style>`;
  });
}

/**
 * Escape a JS payload so it cannot prematurely close the surrounding <script> tag.
 * Browsers terminate <script> on the literal substring `</script` (case-insensitive,
 * regardless of whether a `>` follows), so any occurrence inside the payload — common
 * in templated HTML strings, regex literals, or React server output — must be broken.
 * `<\/script` is semantically identical in JS source but invisible to the HTML parser.
 */
function escapeForScriptTag(code: string): string {
  return code.replace(/<\/script/gi, '<\\/script');
}

/**
 * Escape a CSS payload so it cannot prematurely close the surrounding <style> tag.
 * Same hazard as escapeForScriptTag, but for `</style`. Replaced with `<\/style`,
 * which CSS tokenizers ignore (the backslash is a valid CSS escape character).
 */
function escapeForStyleTag(css: string): string {
  return css.replace(/<\/style/gi, '<\\/style');
}

/**
 * Inline all <script src="..."> tags that reference relative paths.
 * Resolves each unique tag to its replacement asynchronously, then runs a single
 * global regex pass so duplicate tags (e.g. shared vendor chunks) are all rewritten.
 */
async function inlineScripts(
  html: string,
  pluginId: string,
  assetReader: AssetReader
): Promise<string> {
  // Match: <script ... src="..." ...>
  const scriptPattern = /<script\b([^>]*?\bsrc=["'])([^"']+)(["'][^>]*?)>/gi;

  const replacements = new Map<string, string>();

  for (const tagMatch of html.matchAll(scriptPattern)) {
    const fullTag = tagMatch[0];
    const url = tagMatch[2];

    if (replacements.has(fullTag) || isAbsoluteOrRooted(url)) {
      continue;
    }

    const assetPath = url.startsWith('./') ? url.slice(2) : url;
    try {
      const bytes = await assetReader.readPluginAsset(pluginId, assetPath);
      const code = escapeForScriptTag(new TextDecoder('utf-8').decode(bytes));
      const inlineScript = fullTag.includes('type="module"')
        ? `<script type="module">\n${code}\n</script>`
        : `<script>\n${code}\n</script>`;
      replacements.set(fullTag, inlineScript);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn(`[assetInliner] Failed to inline script: ${assetPath}`, err);
      // Leave fullTag absent from replacements so the original tag is preserved
    }
  }

  // Single global pass: every occurrence of every resolved tag is rewritten.
  return html.replace(scriptPattern, (fullTag) => replacements.get(fullTag) ?? fullTag);
}

/**
 * Inline all <link rel="stylesheet" href="..."> tags that reference relative paths.
 * Same single-pass strategy as inlineScripts to handle duplicate stylesheet refs.
 */
async function inlineStylesheets(
  html: string,
  pluginId: string,
  assetReader: AssetReader
): Promise<string> {
  // Match: <link ... rel="stylesheet" ... href="..." ...>
  const linkPattern = /<link\b[^>]*?\brel=["']stylesheet["'][^>]*?\bhref=["']([^"']+)["'][^>]*?>/gi;

  const replacements = new Map<string, string>();

  for (const tagMatch of html.matchAll(linkPattern)) {
    const fullTag = tagMatch[0];
    const url = tagMatch[1];

    if (replacements.has(fullTag) || isAbsoluteOrRooted(url)) {
      continue;
    }

    const assetPath = url.startsWith('./') ? url.slice(2) : url;
    try {
      const bytes = await assetReader.readPluginAsset(pluginId, assetPath);
      const css = escapeForStyleTag(new TextDecoder('utf-8').decode(bytes));
      replacements.set(fullTag, `<style data-source="${assetPath}">\n${css}\n</style>`);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn(`[assetInliner] Failed to inline stylesheet: ${assetPath}`, err);
    }
  }

  return html.replace(linkPattern, (fullTag) => replacements.get(fullTag) ?? fullTag);
}

function isAbsoluteOrRooted(url: string): boolean {
  // http(s)://, //cdn..., data:, blob:, /already-rooted
  return /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('//') || url.startsWith('/');
}
