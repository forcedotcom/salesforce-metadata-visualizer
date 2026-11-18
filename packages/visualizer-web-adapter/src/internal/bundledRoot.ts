/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Resolve the adapter's own `dist/` directory at runtime. After the build
 * step, this is `<package>/dist/`, which contains `plugins/...` and
 * `design-system/platform.css`.
 */
export function resolveBundledRoot(): string {
  // This file compiles to `dist/internal/`, so the root is one level up.
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}
