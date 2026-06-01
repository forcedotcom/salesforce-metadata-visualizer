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
import { createCompositeFileSystem } from '../internal/CompositeFileSystem.js';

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

describe('createCompositeFileSystem', () => {
  let bundledRoot: string;
  let bundledFile: string;
  let outsideFile: string;
  let host: jest.Mocked<IFileSystem>;
  let composite: IFileSystem;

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
    composite = createCompositeFileSystem(host, bundledRoot);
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

  describe('all other IFileSystem members delegate to the host', () => {
    // These methods are NOT routed by the composite — even bundled paths flow
    // through to the host. The framework never calls them with bundled paths,
    // so we don't pay the routing cost. If a future framework code path needs
    // bundled-side handling here, add it explicitly.
    it('writeFile delegates straight to the host (even for bundled paths)', async () => {
      await composite.writeFile(bundledFile, 'data');
      expect(host.writeFile).toHaveBeenCalledWith(bundledFile, 'data');
    });

    it('readDirectory delegates straight to the host (even for bundled paths)', async () => {
      await composite.readDirectory(bundledRoot);
      expect(host.readDirectory).toHaveBeenCalledWith(bundledRoot);
    });

    it('getMetadata delegates straight to the host (even for bundled paths)', async () => {
      await composite.getMetadata(bundledFile);
      expect(host.getMetadata).toHaveBeenCalledWith(bundledFile);
    });

    it('findFiles forwards to host with maxResults', async () => {
      await composite.findFiles('**/*.flexipage', 50);
      expect(host.findFiles).toHaveBeenCalledWith('**/*.flexipage', 50);
    });

    it('getWorkspaceRoot reads from host', () => {
      expect(composite.getWorkspaceRoot()).toBe('/host/workspace');
    });

    it('exposes the host separator', () => {
      const winHost = createHostFileSystem({ separator: '\\' });
      const c = createCompositeFileSystem(winHost, bundledRoot);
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
