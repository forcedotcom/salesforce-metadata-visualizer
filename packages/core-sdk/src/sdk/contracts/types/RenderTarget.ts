/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Where a visualization result came from: a file read from disk, or an
 * in-memory payload handed directly to a plugin by id. Replaces the
 * `filePath === ''` sentinel with a type-level fact — "no backing file" is
 * now `kind: 'payload'`, not an inferred empty string.
 */
export type RenderTarget =
  | { readonly kind: 'file'; readonly filePath: string }
  | { readonly kind: 'payload'; readonly pluginId: string; readonly raw: unknown };
