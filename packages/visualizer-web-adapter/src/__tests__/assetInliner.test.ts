/**
 * Copyright (c) 2026, Salesforce, Inc.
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

    it('should inline duplicate <script> tags pointing at the same asset', async () => {
      // Plugins may legitimately reference the same chunk twice (e.g. a vendor
      // bundle preloaded then loaded as a module). Every occurrence must be rewritten.
      const html = `
<html>
  <head>
    <script src="./assets/vendor.js"></script>
    <script src="./assets/vendor.js"></script>
  </head>
  <body></body>
</html>`;

      const mockReader = createMockReader({
        'assets/vendor.js': 'console.log("vendor");',
      });

      const result = await inlineAssets(html, 'test-plugin', mockReader);

      expect(result).not.toContain('src="./assets/vendor.js"');
      // Both <script src=...> tags should have been replaced with inlined <script> blocks.
      expect(result.match(/console\.log\("vendor"\);/g)?.length).toBe(2);
    });

    it('should inline duplicate <link rel="stylesheet"> tags pointing at the same asset', async () => {
      const html = `
<html>
  <head>
    <link rel="stylesheet" href="./assets/theme.css">
    <link rel="stylesheet" href="./assets/theme.css">
  </head>
  <body></body>
</html>`;

      const mockReader = createMockReader({
        'assets/theme.css': '.theme { color: red; }',
      });

      const result = await inlineAssets(html, 'test-plugin', mockReader);

      expect(result).not.toContain('href="./assets/theme.css"');
      expect(result.match(/\.theme \{ color: red; \}/g)?.length).toBe(2);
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

    describe('script/style tag escaping (XSS prevention)', () => {
      it('should escape </script> sequences in inlined JS payload', async () => {
        const html = `<html><head><script src="./assets/app.js"></script></head><body></body></html>`;
        // Realistic case: a JS bundle containing a string literal with </script>
        // (e.g. React DOMServer output, template strings, regex source).
        const maliciousCode = `const evil = "</script><img src=x onerror=alert(1)>";`;
        const mockReader = createMockReader({ 'assets/app.js': maliciousCode });

        const result = await inlineAssets(html, 'test-plugin', mockReader);

        // What matters: the HTML parser must not see </script inside the payload,
        // so the script envelope can't be terminated early. The escape produces <\/script,
        // which is identical JS source but invisible to the HTML parser.
        const payloadIndex = result.indexOf('const evil =');
        const closingTagIndex = result.indexOf('</script>', payloadIndex);
        const payload = result.slice(payloadIndex, closingTagIndex);
        expect(payload).not.toMatch(/<\/script/i);
        expect(payload).toContain('<\\/script');
      });

      it('should escape </script> case-insensitively (</SCRIPT>, </Script>)', async () => {
        const html = `<html><head><script src="./assets/app.js"></script></head><body></body></html>`;
        const code = `var a = "</SCRIPT >"; var b = "</Script\\n>";`;
        const mockReader = createMockReader({ 'assets/app.js': code });

        const result = await inlineAssets(html, 'test-plugin', mockReader);

        // Both case variants must be neutralized inside the payload.
        const payloadIndex = result.indexOf('var a =');
        const closingTagIndex = result.indexOf('</script>', payloadIndex);
        const payload = result.slice(payloadIndex, closingTagIndex);
        expect(payload).not.toMatch(/<\/script/i);
        // Two escape occurrences expected — one per offending substring.
        expect(payload.match(/<\\\/script/gi)?.length).toBe(2);
      });

      it('should escape </style> sequences in inlined plugin CSS payload', async () => {
        const html = `<html><head><link rel="stylesheet" href="./assets/app.css"></head><body></body></html>`;
        const maliciousCss = `.x::before { content: "</style><script>alert(1)</script>"; }`;
        const mockReader = createMockReader({ 'assets/app.css': maliciousCss });

        const result = await inlineAssets(html, 'test-plugin', mockReader);

        const payloadIndex = result.indexOf('.x::before');
        const closingTagIndex = result.indexOf('</style>', payloadIndex);
        const payload = result.slice(payloadIndex, closingTagIndex);
        expect(payload).not.toMatch(/<\/style/i);
        expect(payload).toContain('<\\/style');
      });

      it('should escape </style> sequences in inlined platform CSS', async () => {
        const html = `<html><head><link rel="stylesheet" href="@dist/design-system/platform.css"></head><body></body></html>`;
        const platformCss = `.brand { content: "</style><script>alert(1)</script>"; }`;
        const mockReader = createMockReader({});

        const result = await inlineAssets(html, 'test-plugin', mockReader, platformCss);

        const payloadIndex = result.indexOf('.brand');
        const closingTagIndex = result.indexOf('</style>', payloadIndex);
        const payload = result.slice(payloadIndex, closingTagIndex);
        expect(payload).not.toMatch(/<\/style/i);
        expect(payload).toContain('<\\/style');
      });

      it('should leave benign payloads untouched (no false-positive escapes)', async () => {
        const html = `<html><head><script src="./assets/app.js"></script><link rel="stylesheet" href="./assets/app.css"></head><body></body></html>`;
        const code = `const greeting = "hello";`;
        const css = `.app { width: 100%; }`;
        const mockReader = createMockReader({
          'assets/app.js': code,
          'assets/app.css': css,
        });

        const result = await inlineAssets(html, 'test-plugin', mockReader);

        expect(result).toContain(code);
        expect(result).toContain(css);
        expect(result).not.toContain('<\\/');
      });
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
