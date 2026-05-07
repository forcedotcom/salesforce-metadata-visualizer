/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { FileMetadata, IFileSystem, ParsedPath, Result } from '@salesforce/metadata-core-sdk';

/**
 * Composite IFileSystem that routes operations between two backing
 * filesystems by path prefix.
 *
 *   - Paths under `bundledRoot` → adapter-owned `node:fs` reads (plugin
 *     React builds bundled into the adapter's dist/).
 *   - Everything else → host-supplied IFileSystem (project files).
 *
 * Why this exists: the framework's existing `visualize(filePath)` flow
 * uses `IPlatformContext.fileSystem` to BOTH parse the user's metadata
 * file AND read the plugin's `index.html` (via HtmlVizGenerator). The
 * web adapter needs the parser-side reads to go through the host's
 * filesystem (so AppStudio's restricted-path rules apply), and the
 * plugin-asset reads to come from the adapter's bundle (so the host's
 * filesystem is never asked for paths it doesn't know about).
 *
 * The adapter wraps the host's IFileSystem in this composite before
 * passing it to the framework. The host implements only its own
 * IFileSystem; the routing is invisible to it.
 */
export class CompositeFileSystem implements IFileSystem {
  /** Cached normalized prefix used for routing decisions. */
  private readonly bundledRootNormalized: string;

  constructor(
    private readonly host: IFileSystem,
    private readonly bundledRoot: string
  ) {
    this.bundledRootNormalized = path.resolve(bundledRoot);
  }

  /** True iff the given path lives under the adapter's bundled root. */
  private isBundled(p: string): boolean {
    if (!p) {
      return false;
    }
    const abs = path.isAbsolute(p) ? path.normalize(p) : path.resolve(p);
    return (
      abs === this.bundledRootNormalized || abs.startsWith(this.bundledRootNormalized + path.sep)
    );
  }

  // -- file IO --------------------------------------------------------------

  async readFile(filePath: string): Promise<Result<string>> {
    if (this.isBundled(filePath)) {
      try {
        return { success: true, data: await fs.readFile(filePath, 'utf-8') };
      } catch (err) {
        return { success: false, error: asError(err) };
      }
    }
    return this.host.readFile(filePath);
  }

  async writeFile(filePath: string, content: string): Promise<Result<void>> {
    // Bundled assets are read-only; route everything else to the host.
    if (this.isBundled(filePath)) {
      return {
        success: false,
        error: new Error('Bundled plugin assets are read-only'),
      };
    }
    return this.host.writeFile(filePath, content);
  }

  async exists(filePath: string): Promise<boolean> {
    if (this.isBundled(filePath)) {
      try {
        await fs.stat(filePath);
        return true;
      } catch {
        return false;
      }
    }
    return this.host.exists(filePath);
  }

  async readDirectory(dirPath: string): Promise<Result<Array<{ name: string; isFile: boolean }>>> {
    if (this.isBundled(dirPath)) {
      try {
        const entries = await fs.readdir(dirPath, { withFileTypes: true });
        return {
          success: true,
          data: entries.map((e) => ({ name: e.name, isFile: e.isFile() })),
        };
      } catch (err) {
        return { success: false, error: asError(err) };
      }
    }
    return this.host.readDirectory(dirPath);
  }

  async getMetadata(filePath: string): Promise<Result<FileMetadata>> {
    if (this.isBundled(filePath)) {
      try {
        await fs.stat(filePath);
        return {
          success: true,
          data: {
            path: filePath,
            fileName: path.basename(filePath),
            extension: path.extname(filePath),
          },
        };
      } catch (err) {
        return { success: false, error: asError(err) };
      }
    }
    return this.host.getMetadata(filePath);
  }

  // -- workspace-scoped operations always go to the host --------------------

  findFiles(pattern: string, maxResults?: number): Promise<Result<string[]>> {
    return this.host.findFiles(pattern, maxResults);
  }

  getWorkspaceRoot(): string | undefined {
    return this.host.getWorkspaceRoot();
  }

  // -- pure-string path helpers — delegate to the host ----------------------
  // (We pick the host's separator so plugin-side path logic stays consistent
  //  with the host's environment.)

  normalizePath(filePath: string): string {
    return this.host.normalizePath(filePath);
  }

  get separator(): string {
    return this.host.separator;
  }

  basename(filePath: string, ext?: string): string {
    return this.host.basename(filePath, ext);
  }

  dirname(filePath: string): string {
    return this.host.dirname(filePath);
  }

  join(...segments: string[]): string {
    return this.host.join(...segments);
  }

  extname(filePath: string): string {
    return this.host.extname(filePath);
  }

  parse(filePath: string): ParsedPath {
    return this.host.parse(filePath);
  }

  relative(from: string, to: string): string {
    return this.host.relative(from, to);
  }

  resolve(...segments: string[]): string {
    return this.host.resolve(...segments);
  }

  isAbsolute(filePath: string): boolean {
    return this.host.isAbsolute(filePath);
  }
}

function asError(value: unknown): Error {
  if (value && typeof value === 'object' && 'message' in value) {
    return value as Error;
  }
  return new Error(String(value));
}
