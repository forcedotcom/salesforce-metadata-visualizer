/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — a read-only Node `IFileSystem` for the seam suite.
 *
 * Real reads via fs/promises + glob over the fixture workspace, so the engine
 * parses the committed metadata through the real framework parse path, not a
 * stub. Modeled on the browser-platform service's `NodeFileSystem`, but
 * test-only: `writeFile` always fails (nothing calls it today), and paths are
 * expected absolute (only `findFiles` uses the root).
 */
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { glob } from 'glob';
import type { IFileSystem, Result, FileMetadata, ParsedPath } from '@salesforce/metadata-core-sdk';

const GLOB_IGNORES = ['**/node_modules/**', '**/.git/**', '**/dist/**'];

const ok = <T>(data: T): Result<T> => ({ success: true, data });
const fail = (error: unknown): Result<never> => ({
  success: false,
  error: error instanceof Error ? error : new Error(String(error)),
});

/** A real `IFileSystem` rooted at an absolute `workspaceRoot`. */
export class NodeFileSystem implements IFileSystem {
  constructor(private readonly workspaceRoot: string) {
    if (!path.isAbsolute(workspaceRoot)) {
      throw new Error(`NodeFileSystem needs an absolute root, got "${workspaceRoot}"`);
    }
  }

  async readFile(filePath: string): Promise<Result<string>> {
    try {
      return ok(await fs.readFile(filePath, 'utf-8'));
    } catch (error) {
      return fail(error);
    }
  }

  async writeFile(filePath: string): Promise<Result<void>> {
    return fail(new Error(`NodeFileSystem is read-only in e2e: ${filePath}`));
  }

  async exists(filePath: string): Promise<boolean> {
    try {
      await fs.stat(filePath);
      return true;
    } catch {
      return false;
    }
  }

  async readDirectory(dirPath: string): Promise<Result<Array<{ name: string; isFile: boolean }>>> {
    try {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });
      return ok(entries.map((e) => ({ name: e.name, isFile: e.isFile() })));
    } catch (error) {
      return fail(error);
    }
  }

  async getMetadata(filePath: string): Promise<Result<FileMetadata>> {
    try {
      await fs.stat(filePath);
      return ok({
        path: filePath,
        fileName: path.basename(filePath),
        extension: path.extname(filePath),
      });
    } catch (error) {
      return fail(error);
    }
  }

  async findFiles(pattern: string, maxResults?: number): Promise<Result<string[]>> {
    try {
      const matches = await glob(pattern, {
        cwd: this.workspaceRoot,
        nodir: true,
        absolute: true,
        ignore: GLOB_IGNORES,
      });
      return ok(typeof maxResults === 'number' ? matches.slice(0, maxResults) : matches);
    } catch (error) {
      return fail(error);
    }
  }

  getWorkspaceRoot(): string | undefined {
    return this.workspaceRoot;
  }

  normalizePath(p: string): string {
    return path.normalize(p);
  }

  readonly separator = path.sep;

  basename(filePath: string, ext?: string): string {
    return path.basename(filePath, ext);
  }

  dirname(filePath: string): string {
    return path.dirname(filePath);
  }

  join(...segments: string[]): string {
    return path.join(...segments);
  }

  extname(filePath: string): string {
    return path.extname(filePath);
  }

  parse(filePath: string): ParsedPath {
    return path.parse(filePath);
  }

  relative(from: string, to: string): string {
    return path.relative(from, to);
  }

  resolve(...segments: string[]): string {
    return path.resolve(...segments);
  }

  isAbsolute(filePath: string): boolean {
    return path.isAbsolute(filePath);
  }
}
