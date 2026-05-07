/**
 * Copyright (c) 2025, Salesforce, Inc.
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
});
