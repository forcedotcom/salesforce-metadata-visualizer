/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { minify } from 'html-minifier-terser';

/**
 * Minifies HTML using html-minifier-terser with production-optimized settings.
 *
 * @param html - HTML string to minify
 * @returns Minified HTML string
 */
export async function minifyHtml(html: string): Promise<string> {
  return await minify(html, {
    collapseWhitespace: true,
    removeComments: true,
    removeRedundantAttributes: true,
    removeScriptTypeAttributes: true,
    removeStyleLinkTypeAttributes: true,
    minifyCSS: true,
    minifyJS: true,
    useShortDoctype: true,
  });
}
