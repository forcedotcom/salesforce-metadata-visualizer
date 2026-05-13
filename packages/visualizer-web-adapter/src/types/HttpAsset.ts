/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Uniform return shape for the adapter's content getters.
 * The host sets `Content-Type` from `contentType`, optionally honors
 * `cacheControl`, and writes `body` to the response. The adapter does
 * not impose a transport (Fastify, Express, etc.).
 */
export interface HttpAsset<TBody = string | Uint8Array> {
  readonly contentType: string;
  readonly body: TBody;
  readonly cacheControl?: string;
  readonly contentEncoding?: string;
  /** Optional ETag for cache validation (computed by adapter for cacheable assets) */
  readonly etag?: string;
}
