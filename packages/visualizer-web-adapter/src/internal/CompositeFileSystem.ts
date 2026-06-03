/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { IFileSystem, Result } from '@salesforce/metadata-core-sdk';

/**
 * Wrap a host `IFileSystem` so reads under `bundledRoot` resolve through
 * `node:fs` against the adapter's bundled plugin assets, while every other
 * call passes through to the host unchanged.
 *
 * Why this exists: the framework's `visualize(filePath)` flow uses
 * `IPlatformContext.fileSystem` to BOTH parse the user's metadata file AND
 * read the plugin's `index.html` (via HtmlVizGenerator). The web adapter
 * needs the parser-side reads to go through the host's filesystem (so
 * AppStudio's restricted-path rules apply), and the plugin-asset reads to
 * come from the adapter's bundle (so the host's filesystem is never asked
 * for paths it doesn't know about).
 *
 * Only `readFile` and `exists` actually need bundled-side handling — every
 * other `IFileSystem` method (path helpers, workspace ops, writeFile, etc.)
 * is forwarded verbatim. We use a `Proxy` rather than a class with delegating
 * stubs so the wrapper stays in sync automatically when `IFileSystem` grows
 * new members.
 */
export function createCompositeFileSystem(host: IFileSystem, bundledRoot: string): IFileSystem {
  const bundledRootNormalized = path.resolve(bundledRoot);

  const isBundled = (p: string): boolean => {
    if (!p) {
      return false;
    }
    const abs = path.isAbsolute(p) ? path.normalize(p) : path.resolve(p);
    return abs === bundledRootNormalized || abs.startsWith(bundledRootNormalized + path.sep);
  };

  const readFile = async (filePath: string): Promise<Result<string>> => {
    if (!isBundled(filePath)) {
      return host.readFile(filePath);
    }
    try {
      return { success: true, data: await fs.readFile(filePath, 'utf-8') };
    } catch (err) {
      return { success: false, error: asError(err) };
    }
  };

  const exists = async (filePath: string): Promise<boolean> => {
    if (!isBundled(filePath)) {
      return host.exists(filePath);
    }
    try {
      await fs.stat(filePath);
      return true;
    } catch {
      return false;
    }
  };

  return new Proxy(host, {
    get(target: IFileSystem, prop: string | symbol): unknown {
      if (prop === 'readFile') {
        return readFile;
      }
      if (prop === 'exists') {
        return exists;
      }
      const value = (target as unknown as Record<string | symbol, unknown>)[prop];
      // Bind methods to the host so `this` resolves correctly inside them.
      return typeof value === 'function'
        ? (value as (...args: unknown[]) => unknown).bind(target)
        : value;
    },
  });
}

function asError(value: unknown): Error {
  if (value && typeof value === 'object' && 'message' in value) {
    return value as Error;
  }
  return new Error(String(value));
}
