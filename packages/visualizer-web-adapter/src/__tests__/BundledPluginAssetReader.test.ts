/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { BundledPluginAssetReader } from '../pluginAssets/BundledPluginAssetReader.js';
import { AssetNotFoundError, PluginNotFoundError } from '../errors/index.js';

describe('BundledPluginAssetReader', () => {
  let bundledRoot: string;

  beforeAll(async () => {
    // Build a fake "dist/" with the layout the reader expects.
    bundledRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'web-adapter-test-'));
    const schemaUi = path.join(bundledRoot, 'plugins', 'schema', 'ui');
    await fs.mkdir(path.join(schemaUi, 'assets'), { recursive: true });
    await fs.writeFile(path.join(schemaUi, 'index.html'), '<html>schema</html>');
    await fs.writeFile(path.join(schemaUi, 'assets', 'index-abc.js'), 'console.log(1)');

    await fs.mkdir(path.join(bundledRoot, 'design-system'), { recursive: true });
    await fs.writeFile(
      path.join(bundledRoot, 'design-system', 'platform.css'),
      'body { color: red; }'
    );
    await fs.writeFile(
      path.join(bundledRoot, 'design-system', 'light-design-system.css'),
      'body { color: black; }'
    );
    await fs.writeFile(
      path.join(bundledRoot, 'design-system', 'navy_dark-design-system.css'),
      'body { color: white; }'
    );
  });

  afterAll(async () => {
    await fs.rm(bundledRoot, { recursive: true, force: true });
  });

  it('reads index.html for a known plugin', async () => {
    const r = new BundledPluginAssetReader(bundledRoot);
    await expect(r.readPluginIndexHtml('schema')).resolves.toBe('<html>schema</html>');
  });

  it('throws PluginNotFoundError for an unknown plugin', async () => {
    const r = new BundledPluginAssetReader(bundledRoot);
    await expect(r.readPluginIndexHtml('nope')).rejects.toBeInstanceOf(PluginNotFoundError);
  });

  it('reads a plugin asset by relative path', async () => {
    const r = new BundledPluginAssetReader(bundledRoot);
    const bytes = await r.readPluginAsset('schema', 'assets/index-abc.js');
    expect(Buffer.from(bytes).toString('utf-8')).toBe('console.log(1)');
  });

  it('throws AssetNotFoundError for a missing asset', async () => {
    const r = new BundledPluginAssetReader(bundledRoot);
    await expect(r.readPluginAsset('schema', 'assets/nope.js')).rejects.toBeInstanceOf(
      AssetNotFoundError
    );
  });

  it('reads the platform CSS', async () => {
    const r = new BundledPluginAssetReader(bundledRoot);
    await expect(r.readDesignSystemCss()).resolves.toBe('body { color: red; }');
  });

  it('reads the default platform CSS when no theme is passed', async () => {
    const r = new BundledPluginAssetReader(bundledRoot);
    await expect(r.readDesignSystemCss(undefined)).resolves.toBe('body { color: red; }');
  });

  it("reads the composed light sheet for theme 'light'", async () => {
    const r = new BundledPluginAssetReader(bundledRoot);
    await expect(r.readDesignSystemCss('light')).resolves.toBe('body { color: black; }');
  });

  it("reads the composed navy_dark sheet for theme 'navy_dark'", async () => {
    const r = new BundledPluginAssetReader(bundledRoot);
    await expect(r.readDesignSystemCss('navy_dark')).resolves.toBe('body { color: white; }');
  });

  it('throws a descriptive error naming the theme when its sheet is missing', async () => {
    // Point at a root that has no design-system sheets at all.
    const emptyRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'web-adapter-empty-'));
    try {
      const r = new BundledPluginAssetReader(emptyRoot);
      await expect(r.readDesignSystemCss('light')).rejects.toThrow(
        /Platform CSS for theme 'light' not found/
      );
    } finally {
      await fs.rm(emptyRoot, { recursive: true, force: true });
    }
  });
});
