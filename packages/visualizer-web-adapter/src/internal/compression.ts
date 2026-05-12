/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { brotliCompressSync, constants } from 'zlib';

/**
 * Compresses HTML using Brotli compression to achieve ~70-75% size reduction.
 *
 * Brotli is chosen because:
 *  - Achieves 70-75% compression on HTML bundles (better than gzip's 72%)
 *  - Excellent for text content with repeated patterns (CSS, JS, HTML)
 *
 * The compression level is set to 6 (balanced speed/ratio):
 *  - Level 0-3: Fast but lower compression
 *  - Level 4-6: Balanced (production default)
 *  - Level 7-11: Maximum compression but much slower
 *
 * @param html - HTML string to compress
 * @returns Brotli-compressed buffer (binary data)
 */
export function compressHtml(html: string): Buffer {
  // Convert string to Buffer
  const buffer = Buffer.from(html, 'utf-8');

  // Compress with Brotli at quality level 6 (balanced)
  return brotliCompressSync(buffer, {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: 6,
      [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
    },
  });
}
