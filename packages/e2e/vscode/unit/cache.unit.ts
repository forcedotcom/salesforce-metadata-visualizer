/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import {
  cacheDirFor,
  extensionsDirName,
  hostCacheKey,
  installedCoreVersion,
  needsCoreInstall,
  parseCliVersion,
} from '../helpers/cache.js';

const CORE_ID = 'publisher.core-ext';
const host = { version: '1.95.0', commit: 'abcdef1234567890', platform: 'darwin', arch: 'arm64' };

const tmps: string[] = [];

test.afterEach(() => {
  for (const d of tmps.splice(0)) {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

function tmpDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-cache-'));
  tmps.push(dir);
  return dir;
}

function installCore(extensionsDir: string, version: string): void {
  const dir = path.join(extensionsDir, `${CORE_ID}-${version}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'core-ext', version }));
}

test.describe('parseCliVersion', () => {
  test('parses version and commit', () => {
    expect(parseCliVersion('1.95.0\nabcdef1234567890abcdef1234567890abcdef12\nx64\n')).toEqual({
      version: '1.95.0',
      commit: 'abcdef1234567890abcdef1234567890abcdef12',
    });
  });

  test('handles CRLF and blank lines', () => {
    expect(parseCliVersion('\r\n1.95.0\r\nabcdef12\r\n')).toEqual({
      version: '1.95.0',
      commit: 'abcdef12',
    });
  });

  test('throws on empty output', () => {
    expect(() => parseCliVersion('')).toThrow(/bad version line/);
  });

  test('throws on a bad version line', () => {
    expect(() => parseCliVersion('not-a-version\nabcdef12')).toThrow(/bad version line/);
  });

  test('throws on a missing or bad commit line', () => {
    expect(() => parseCliVersion('1.95.0')).toThrow(/bad commit line/);
    expect(() => parseCliVersion('1.95.0\nzzzz')).toThrow(/bad commit line/);
  });
});

test.describe('hostCacheKey', () => {
  test('builds the key with a short commit', () => {
    expect(hostCacheKey(host)).toBe('darwin-arm64-1.95.0-abcdef12');
  });

  test('differs by version, commit, platform and arch', () => {
    const base = hostCacheKey(host);
    expect(hostCacheKey({ ...host, version: '1.96.0' })).not.toBe(base);
    expect(hostCacheKey({ ...host, commit: '12345678aaaa' })).not.toBe(base);
    expect(hostCacheKey({ ...host, platform: 'linux' })).not.toBe(base);
    expect(hostCacheKey({ ...host, arch: 'x64' })).not.toBe(base);
  });

  test('sanitizes unsafe characters', () => {
    expect(hostCacheKey({ ...host, version: '1.95.0-insider/x y' })).toMatch(/^[A-Za-z0-9._-]+$/);
  });
});

test.describe('extensionsDirName', () => {
  const key = hostCacheKey(host);

  test('host change gives a different dir for the same pin', () => {
    const a = extensionsDirName({ vsix: false, hostKey: key, coreVersion: '1.2.3' });
    const b = extensionsDirName({
      vsix: false,
      hostKey: hostCacheKey({ ...host, version: '1.96.0' }),
      coreVersion: '1.2.3',
    });
    expect(a).not.toBe(b);
  });

  test('vsix and source differ', () => {
    expect(extensionsDirName({ vsix: true, hostKey: key })).toBe(`extensions-vsix-${key}`);
    expect(extensionsDirName({ vsix: false, hostKey: key })).toBe(`extensions-source-${key}`);
  });

  test('pin adds a suffix', () => {
    expect(extensionsDirName({ vsix: false, hostKey: key, coreVersion: '1.2.3' })).toBe(
      `extensions-source-${key}-core-1.2.3`
    );
    expect(extensionsDirName({ vsix: false, hostKey: key, coreVersion: '1.2.3' })).not.toBe(
      extensionsDirName({ vsix: false, hostKey: key, coreVersion: '1.2.4' })
    );
  });
});

test.describe('cacheDirFor', () => {
  const opts = { vsix: false, platform: 'darwin', arch: 'arm64' };
  const a = parseCliVersion('1.95.0\nabcdef1234567890\n');

  test('same host and options give the same dir', () => {
    const again = parseCliVersion('1.95.0\nabcdef1234567890\n');
    expect(cacheDirFor(a, opts)).toBe(cacheDirFor(again, opts));
    expect(cacheDirFor(a, opts)).toBe(
      extensionsDirName({ vsix: false, hostKey: hostCacheKey(host) })
    );
  });

  test('a different commit gives a different dir', () => {
    const b = parseCliVersion('1.95.0\n12345678aaaaaaaa\n');
    expect(cacheDirFor(a, opts)).not.toBe(cacheDirFor(b, opts));
  });

  test('a different version gives a different dir', () => {
    const b = parseCliVersion('1.96.0\nabcdef1234567890\n');
    expect(cacheDirFor(a, opts)).not.toBe(cacheDirFor(b, opts));
  });

  test('vsix and source differ', () => {
    expect(cacheDirFor(a, { ...opts, vsix: true })).not.toBe(cacheDirFor(a, opts));
  });

  test('a core pin changes the dir', () => {
    expect(cacheDirFor(a, { ...opts, coreVersion: '65.1.0' })).not.toBe(cacheDirFor(a, opts));
  });

  test('platform and arch change the dir', () => {
    expect(cacheDirFor(a, { ...opts, platform: 'linux' })).not.toBe(cacheDirFor(a, opts));
    expect(cacheDirFor(a, { ...opts, arch: 'x64' })).not.toBe(cacheDirFor(a, opts));
  });

  test('defaults to this machine', () => {
    expect(cacheDirFor(a, { vsix: false })).toBe(
      cacheDirFor(a, { vsix: false, platform: process.platform, arch: process.arch })
    );
  });
});

test.describe('installedCoreVersion', () => {
  test('reads the installed version', () => {
    const dir = tmpDir();
    installCore(dir, '1.2.3');
    expect(installedCoreVersion(dir, CORE_ID)).toBe('1.2.3');
  });

  test('skips dirs listed in .obsolete', () => {
    const dir = tmpDir();
    installCore(dir, '65.9.0');
    installCore(dir, '65.10.0');
    fs.writeFileSync(path.join(dir, '.obsolete'), JSON.stringify({ [`${CORE_ID}-65.10.0`]: true }));
    expect(installedCoreVersion(dir, CORE_ID)).toBe('65.9.0');
  });

  test('picks the newer when the older is obsolete', () => {
    const dir = tmpDir();
    installCore(dir, '65.9.0');
    installCore(dir, '65.10.0');
    fs.writeFileSync(path.join(dir, '.obsolete'), JSON.stringify({ [`${CORE_ID}-65.9.0`]: true }));
    expect(installedCoreVersion(dir, CORE_ID)).toBe('65.10.0');
  });

  test('picks the highest version in numeric order without .obsolete', () => {
    const dir = tmpDir();
    installCore(dir, '65.9.0');
    installCore(dir, '65.10.0');
    expect(installedCoreVersion(dir, CORE_ID)).toBe('65.10.0');
  });

  test('ignores a corrupt .obsolete', () => {
    const dir = tmpDir();
    installCore(dir, '1.2.3');
    fs.writeFileSync(path.join(dir, '.obsolete'), '{ not json');
    expect(installedCoreVersion(dir, CORE_ID)).toBe('1.2.3');
  });

  test('is undefined when absent', () => {
    const dir = tmpDir();
    fs.mkdirSync(path.join(dir, 'other.ext-1.0.0'));
    expect(installedCoreVersion(dir, CORE_ID)).toBeUndefined();
  });

  test('is undefined when the dir does not exist', () => {
    expect(installedCoreVersion(path.join(tmpDir(), 'nope'), CORE_ID)).toBeUndefined();
  });

  test('is undefined for a corrupt package.json', () => {
    const dir = tmpDir();
    const ext = path.join(dir, `${CORE_ID}-1.2.3`);
    fs.mkdirSync(ext);
    fs.writeFileSync(path.join(ext, 'package.json'), '{ not json');
    expect(installedCoreVersion(dir, CORE_ID)).toBeUndefined();
  });
});

test.describe('needsCoreInstall', () => {
  test('true for an empty dir', () => {
    expect(needsCoreInstall(tmpDir(), CORE_ID)).toBe(true);
    expect(needsCoreInstall(tmpDir(), CORE_ID, '1.2.3')).toBe(true);
  });

  test('unpinned and cached: no reinstall', () => {
    const dir = tmpDir();
    installCore(dir, '1.2.3');
    expect(needsCoreInstall(dir, CORE_ID)).toBe(false);
  });

  test('pinned and matching: no reinstall', () => {
    const dir = tmpDir();
    installCore(dir, '1.2.3');
    expect(needsCoreInstall(dir, CORE_ID, '1.2.3')).toBe(false);
  });

  test('pinned and mismatching: install', () => {
    const dir = tmpDir();
    installCore(dir, '1.2.3');
    expect(needsCoreInstall(dir, CORE_ID, '1.2.4')).toBe(true);
  });
});
