/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Mime-type lookup for file extensions plugins emit. Closed universe — we
 * own the plugin build pipeline, so we know every shape that lands in
 * `dist/plugins/<id>/ui/`. Anything we don't recognize falls back to
 * `application/octet-stream` rather than guessing.
 */
const EXT_TO_MIME: Record<string, string> = {
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.eot': 'application/vnd.ms-fontobject',
  '.map': 'application/json; charset=utf-8',
};

export function inferContentType(filePath: string): string {
  const idx = filePath.lastIndexOf('.');
  if (idx < 0) {
    return 'application/octet-stream';
  }
  const ext = filePath.slice(idx).toLowerCase();
  return EXT_TO_MIME[ext] ?? 'application/octet-stream';
}
