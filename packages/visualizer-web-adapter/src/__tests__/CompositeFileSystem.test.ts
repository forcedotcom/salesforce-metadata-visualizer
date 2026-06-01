/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import type { IFileSystem } from '@salesforce/metadata-core-sdk';
import { CompositeFileSystem } from '../internal/CompositeFileSystem.js';

/**
 * Build an `IFileSystem` mock with all methods stubbed. Tests can override
 * specific methods. Path helpers default to Node's posix-aware `path`.
 */
function createHostFileSystem(overrides: Partial<IFileSystem> = {}): jest.Mocked<IFileSystem> {
  return {
    readFile: jest.fn(async () => ({ success: true, data: 'host-content' })),
    writeFile: jest.fn(async () => ({ success: true, data: undefined })),
    exists: jest.fn(async () => true),
    getMetadata: jest.fn(async (p: string) => ({
      success: true,
      data: { path: p, fileName: path.basename(p), extension: path.extname(p) },
    })),
    readDirectory: jest.fn(async () => ({ success: true, data: [] })),
    findFiles: jest.fn(async () => ({ success: true, data: [] })),
    getWorkspaceRoot: jest.fn(() => '/host/workspace'),
    normalizePath: jest.fn((p: string) => p),
    separator: '/',
    basename: jest.fn((p: string, ext?: string) => path.basename(p, ext)),
    dirname: jest.fn((p: string) => path.dirname(p)),
    join: jest.fn((...segs: string[]) => path.join(...segs)),
    extname: jest.fn((p: string) => path.extname(p)),
    parse: jest.fn((p: string) => path.parse(p)),
    relative: jest.fn((from: string, to: string) => path.relative(from, to)),
    resolve: jest.fn((...segs: string[]) => path.resolve(...segs)),
    isAbsolute: jest.fn((p: string) => path.isAbsolute(p)),
    ...overrides,
  } as jest.Mocked<IFileSystem>;
}

describe('CompositeFileSystem', () => {
  let bundledRoot: string;
  let bundledFile: string;
  let outsideFile: string;
  let host: jest.Mocked<IFileSystem>;
  let composite: CompositeFileSystem;

  beforeAll(async () => {
    bundledRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'composite-fs-'));
    bundledFile = path.join(bundledRoot, 'plugins', 'schema', 'ui', 'index.html');
    await fs.mkdir(path.dirname(bundledFile), { recursive: true });
    await fs.writeFile(bundledFile, '<html>schema</html>');
    outsideFile = path.join(bundledRoot, '..', 'project', 'Account.flexipage');
  });

  afterAll(async () => {
    await fs.rm(bundledRoot, { recursive: true, force: true });
  });

  beforeEach(() => {
    host = createHostFileSystem();
    composite = new CompositeFileSystem(host, bundledRoot);
  });

  describe('readFile routing', () => {
    it('reads bundled paths from disk (not via host)', async () => {
      const result = await composite.readFile(bundledFile);

      expect(result.success).toBe(true);
      expect(result.success && result.data).toBe('<html>schema</html>');
      expect(host.readFile).not.toHaveBeenCalled();
    });

    it('returns failure Result when bundled file is missing', async () => {
      const missing = path.join(bundledRoot, 'plugins', 'gone', 'ui', 'nope.html');
      const result = await composite.readFile(missing);

      expect(result.success).toBe(false);
    });

    it('routes non-bundled paths to the host', async () => {
      await composite.readFile(outsideFile);
      expect(host.readFile).toHaveBeenCalledWith(outsideFile);
    });
  });

  describe('writeFile routing', () => {
    it('rejects writes to bundled paths as read-only', async () => {
      const result = await composite.writeFile(bundledFile, 'new');

      expect(result.success).toBe(false);
      expect(host.writeFile).not.toHaveBeenCalled();
      expect(result.error?.message).toMatch(/read-only/i);
    });

    it('routes non-bundled writes to the host', async () => {
      await composite.writeFile(outsideFile, 'data');
      expect(host.writeFile).toHaveBeenCalledWith(outsideFile, 'data');
    });
  });

  describe('exists routing', () => {
    it('reports true for bundled files that exist', async () => {
      expect(await composite.exists(bundledFile)).toBe(true);
      expect(host.exists).not.toHaveBeenCalled();
    });

    it('reports false for missing bundled files (not an exception)', async () => {
      const missing = path.join(bundledRoot, 'plugins', 'never-existed.html');
      expect(await composite.exists(missing)).toBe(false);
    });

    it('routes non-bundled exists checks to the host', async () => {
      await composite.exists(outsideFile);
      expect(host.exists).toHaveBeenCalledWith(outsideFile);
    });
  });

  describe('readDirectory routing', () => {
    it('lists bundled directory entries from disk', async () => {
      const result = await composite.readDirectory(
        path.join(bundledRoot, 'plugins', 'schema', 'ui')
      );

      expect(result.success).toBe(true);
      const entries = result.data ?? [];
      const names = entries.map((e) => e.name).sort();
      expect(names).toContain('index.html');
      const indexEntry = entries.find((e) => e.name === 'index.html');
      expect(indexEntry?.isFile).toBe(true);
      expect(host.readDirectory).not.toHaveBeenCalled();
    });

    it('returns failure for missing bundled directory', async () => {
      const missing = path.join(bundledRoot, 'no-such-dir');
      const result = await composite.readDirectory(missing);
      expect(result.success).toBe(false);
    });

    it('routes non-bundled paths to the host', async () => {
      await composite.readDirectory('/some/host/path');
      expect(host.readDirectory).toHaveBeenCalledWith('/some/host/path');
    });
  });

  describe('getMetadata routing', () => {
    it('returns metadata for bundled files', async () => {
      const result = await composite.getMetadata(bundledFile);
      expect(result.success).toBe(true);
      expect(result.data?.fileName).toBe('index.html');
      expect(result.data?.extension).toBe('.html');
      expect(result.data?.path).toBe(bundledFile);
    });

    it('returns failure for missing bundled files', async () => {
      const result = await composite.getMetadata(path.join(bundledRoot, 'missing.txt'));
      expect(result.success).toBe(false);
    });

    it('routes non-bundled paths to the host', async () => {
      await composite.getMetadata(outsideFile);
      expect(host.getMetadata).toHaveBeenCalledWith(outsideFile);
    });
  });

  describe('routing edge cases', () => {
    it('treats the bundledRoot itself as bundled', async () => {
      await composite.readFile(bundledRoot);
      expect(host.readFile).not.toHaveBeenCalled();
    });

    it('does not match a sibling directory whose path shares the prefix', async () => {
      const decoy = `${bundledRoot}-other/file.txt`;
      await composite.readFile(decoy);
      expect(host.readFile).toHaveBeenCalledWith(decoy);
    });

    it('routes empty paths to the host', async () => {
      await composite.readFile('');
      expect(host.readFile).toHaveBeenCalledWith('');
    });
  });

  describe('workspace and path helpers delegate to the host', () => {
    it('findFiles forwards to host with maxResults', async () => {
      await composite.findFiles('**/*.flexipage', 50);
      expect(host.findFiles).toHaveBeenCalledWith('**/*.flexipage', 50);
    });

    it('getWorkspaceRoot reads from host', () => {
      expect(composite.getWorkspaceRoot()).toBe('/host/workspace');
    });

    it('exposes the host separator', () => {
      const winHost = createHostFileSystem({ separator: '\\' });
      const c = new CompositeFileSystem(winHost, bundledRoot);
      expect(c.separator).toBe('\\');
    });

    it('delegates normalizePath to the host', () => {
      composite.normalizePath('/some/path');
      expect(host.normalizePath).toHaveBeenCalledWith('/some/path');
    });

    it('delegates basename to the host', () => {
      composite.basename('/x/y/z.txt', '.txt');
      expect(host.basename).toHaveBeenCalledWith('/x/y/z.txt', '.txt');
    });

    it('delegates dirname to the host', () => {
      composite.dirname('/x/y/z.txt');
      expect(host.dirname).toHaveBeenCalledWith('/x/y/z.txt');
    });

    it('delegates extname to the host', () => {
      composite.extname('/x/y/z.txt');
      expect(host.extname).toHaveBeenCalledWith('/x/y/z.txt');
    });

    it('delegates parse to the host', () => {
      composite.parse('/x/y/z.txt');
      expect(host.parse).toHaveBeenCalledWith('/x/y/z.txt');
    });

    it('delegates relative to the host', () => {
      composite.relative('/from', '/to');
      expect(host.relative).toHaveBeenCalledWith('/from', '/to');
    });

    it('delegates resolve to the host', () => {
      composite.resolve('/a', 'b');
      expect(host.resolve).toHaveBeenCalledWith('/a', 'b');
    });

    it('delegates isAbsolute to the host', () => {
      composite.isAbsolute('/x');
      expect(host.isAbsolute).toHaveBeenCalledWith('/x');
    });

    it('delegates join to the host', () => {
      composite.join('a', 'b', 'c');
      expect(host.join).toHaveBeenCalledWith('a', 'b', 'c');
    });
  });
});
