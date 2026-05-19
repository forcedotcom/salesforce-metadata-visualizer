/**
 * Copyright (c) 2025, Salesforce, Inc.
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
    return `<style data-source="platform-css">\n${platformCss}\n</style>`;
  });
}

/**
 * Inline all <script src="..."> tags that reference relative paths.
 */
async function inlineScripts(
  html: string,
  pluginId: string,
  assetReader: AssetReader
): Promise<string> {
  // Match: <script ... src="..." ...>
  const scriptPattern = /<script\b([^>]*?\bsrc=["'])([^"']+)(["'][^>]*?)>/gi;

  const matches: Array<{ match: string; attrs: string; url: string; trailing: string }> = [];
  let match: RegExpExecArray | null;

  // Reset regex state
  scriptPattern.lastIndex = 0;

  while ((match = scriptPattern.exec(html)) !== null) {
    matches.push({
      match: match[0],
      attrs: match[1],
      url: match[2],
      trailing: match[3],
    });
  }

  // Process each script tag
  for (const { match, url } of matches) {
    if (isAbsoluteOrRooted(url)) {
      continue; // Skip external scripts
    }

    const assetPath = url.startsWith('./') ? url.slice(2) : url;

    try {
      const bytes = await assetReader.readPluginAsset(pluginId, assetPath);
      const code = new TextDecoder('utf-8').decode(bytes);

      // Replace with inline script (preserve type and other attributes if present)
      const inlineScript = match.includes('type="module"')
        ? `<script type="module">\n${code}\n</script>`
        : `<script>\n${code}\n</script>`;

      // Use replacer function to avoid $ replacement patterns in code
      html = html.replace(match, () => inlineScript);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn(`[assetInliner] Failed to inline script: ${assetPath}`, err);
      // Keep original tag if asset can't be read
    }
  }

  return html;
}

/**
 * Inline all <link rel="stylesheet" href="..."> tags that reference relative paths.
 */
async function inlineStylesheets(
  html: string,
  pluginId: string,
  assetReader: AssetReader
): Promise<string> {
  // Match: <link ... rel="stylesheet" ... href="..." ...>
  const linkPattern = /<link\b[^>]*?\brel=["']stylesheet["'][^>]*?\bhref=["']([^"']+)["'][^>]*?>/gi;

  const matches: Array<{ match: string; url: string }> = [];
  let match: RegExpExecArray | null;

  // Reset regex state
  linkPattern.lastIndex = 0;

  while ((match = linkPattern.exec(html)) !== null) {
    matches.push({
      match: match[0],
      url: match[1],
    });
  }

  // Process each link tag
  for (const { match, url } of matches) {
    if (isAbsoluteOrRooted(url)) {
      continue; // Skip external stylesheets
    }

    const assetPath = url.startsWith('./') ? url.slice(2) : url;

    try {
      const bytes = await assetReader.readPluginAsset(pluginId, assetPath);
      const css = new TextDecoder('utf-8').decode(bytes);

      // Replace with inline style
      const inlineStyle = `<style data-source="${assetPath}">\n${css}\n</style>`;
      // Use replacer function to avoid $ replacement patterns in css
      html = html.replace(match, () => inlineStyle);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn(`[assetInliner] Failed to inline stylesheet: ${assetPath}`, err);
      // Keep original tag if asset can't be read
    }
  }

  return html;
}

function isAbsoluteOrRooted(url: string): boolean {
  // http(s)://, //cdn..., data:, blob:, /already-rooted
  return /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('//') || url.startsWith('/');
}
