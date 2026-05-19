/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { inlineAssets } from '../internal/assetInliner.js';
import { BundledPluginAssetReader } from '../pluginAssets/BundledPluginAssetReader.js';

/**
 * Asset reader interface for testing - extracts the public methods we need to mock
 */
type AssetReader = Pick<
  BundledPluginAssetReader,
  'readPluginIndexHtml' | 'readPluginAsset' | 'readDesignSystemCss'
>;

describe('assetInliner', () => {
  describe('inlineAssets', () => {
    it('should inline platform CSS from @dist/ references', async () => {
      const html = `
<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" href="@dist/design-system/platform.css">
</head>
<body></body>
</html>`;

      const platformCss = 'body { margin: 0; }';
      const mockReader = createMockReader({});

      const result = await inlineAssets(html, 'test-plugin', mockReader, platformCss);

      expect(result).toContain('<style data-source="platform-css">');
      expect(result).toContain('body { margin: 0; }');
      expect(result).not.toContain('@dist/design-system/platform.css');
    });

    it('should inline script tags with relative src', async () => {
      const html = `
<!DOCTYPE html>
<html>
<head>
  <script type="module" crossorigin src="./assets/index-abc.js"></script>
</head>
<body></body>
</html>`;

      const mockReader = createMockReader({
        'assets/index-abc.js': 'console.log("hello");',
      });

      const result = await inlineAssets(html, 'test-plugin', mockReader);

      expect(result).toContain('<script type="module">');
      expect(result).toContain('console.log("hello");');
      expect(result).not.toContain('src="./assets/index-abc.js"');
    });

    it('should inline stylesheet tags with relative href', async () => {
      const html = `
<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" crossorigin href="./assets/index-def.css">
</head>
<body></body>
</html>`;

      const mockReader = createMockReader({
        'assets/index-def.css': '.container { width: 100%; }',
      });

      const result = await inlineAssets(html, 'test-plugin', mockReader);

      expect(result).toContain('<style data-source="assets/index-def.css">');
      expect(result).toContain('.container { width: 100%; }');
      expect(result).not.toContain('href="./assets/index-def.css"');
    });

    it('should skip absolute URLs', async () => {
      const html = `
<!DOCTYPE html>
<html>
<head>
  <script src="https://cdn.example.com/lib.js"></script>
  <link rel="stylesheet" href="https://cdn.example.com/style.css">
</head>
<body></body>
</html>`;

      const mockReader = createMockReader({});

      const result = await inlineAssets(html, 'test-plugin', mockReader);

      expect(result).toContain('src="https://cdn.example.com/lib.js"');
      expect(result).toContain('href="https://cdn.example.com/style.css"');
    });

    it('should skip protocol-relative URLs', async () => {
      const html = `
<!DOCTYPE html>
<html>
<head>
  <script src="//cdn.example.com/lib.js"></script>
  <link rel="stylesheet" href="//cdn.example.com/style.css">
</head>
<body></body>
</html>`;

      const mockReader = createMockReader({});

      const result = await inlineAssets(html, 'test-plugin', mockReader);

      expect(result).toContain('src="//cdn.example.com/lib.js"');
      expect(result).toContain('href="//cdn.example.com/style.css"');
    });

    it('should handle missing assets gracefully', async () => {
      const html = `
<!DOCTYPE html>
<html>
<head>
  <script src="./missing.js"></script>
</head>
<body></body>
</html>`;

      const mockReader = createMockReader({});

      // Should not throw - keeps original tag
      const result = await inlineAssets(html, 'test-plugin', mockReader);

      expect(result).toContain('src="./missing.js"');
    });

    it('should inline multiple assets', async () => {
      const html = `
<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" href="@dist/design-system/platform.css">
  <link rel="stylesheet" href="./assets/index.css">
  <script type="module" src="./assets/index.js"></script>
</head>
<body></body>
</html>`;

      const platformCss = 'body { margin: 0; }';
      const mockReader = createMockReader({
        'assets/index.css': '.app { height: 100vh; }',
        'assets/index.js': 'console.log("app");',
      });

      const result = await inlineAssets(html, 'test-plugin', mockReader, platformCss);

      expect(result).toContain('body { margin: 0; }');
      expect(result).toContain('.app { height: 100vh; }');
      expect(result).toContain('console.log("app");');
      expect(result).not.toContain('@dist/');
      expect(result).not.toContain('href="./assets/');
      expect(result).not.toContain('src="./assets/');
    });
  });
});

/**
 * Create a mock asset reader for testing.
 */
function createMockReader(assets: Record<string, string>): AssetReader {
  return {
    async readPluginIndexHtml(): Promise<string> {
      throw new Error('Not implemented in mock');
    },
    async readPluginAsset(_pluginId: string, relativePath: string): Promise<Uint8Array> {
      const content = assets[relativePath];
      if (!content) {
        throw new Error(`Asset not found: ${relativePath}`);
      }
      return new TextEncoder().encode(content);
    },
    async readDesignSystemCss(): Promise<string> {
      throw new Error('Not implemented in mock');
    },
  };
}
