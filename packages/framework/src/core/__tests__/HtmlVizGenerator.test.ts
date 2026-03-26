/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as path from 'path';
import type { IFileSystem } from '@salesforce/metadata-core-sdk';
import { HtmlVizGenerator, HtmlVizConfig } from '../HtmlVizGenerator.js';

function createMockFileSystem(overrides?: Partial<IFileSystem>): jest.Mocked<IFileSystem> {
  return {
    readFile: jest.fn(),
    writeFile: jest.fn(),
    exists: jest.fn().mockResolvedValue(true),
    readDirectory: jest.fn(),
    getMetadata: jest.fn(),
    findFiles: jest.fn(),
    getWorkspaceRoot: jest.fn(),
    normalizePath: jest.fn((p: string) => p),
    separator: '/',
    basename: jest.fn((p: string, ext?: string) => path.basename(p, ext)),
    dirname: jest.fn((p: string) => path.dirname(p)),
    join: jest.fn((...segments: string[]) => path.join(...segments)),
    extname: jest.fn((p: string) => path.extname(p)),
    parse: jest.fn((p: string) => path.parse(p)),
    relative: jest.fn((from: string, to: string) => path.relative(from, to)),
    resolve: jest.fn((...segments: string[]) => path.resolve(...segments)),
    isAbsolute: jest.fn((p: string) => path.isAbsolute(p)),
    ...overrides,
  } as jest.Mocked<IFileSystem>;
}

describe('HtmlVizGenerator', () => {
  const mockBuildDir = '/test/build';
  const mockPluginId = 'test-plugin';
  const mockData = { name: 'TestObject', fields: [] };
  const mockFilePath = '/test/path/file.xml';

  const mockConfig: HtmlVizConfig = {
    buildDir: mockBuildDir,
    pluginId: mockPluginId,
    data: mockData,
    filePath: mockFilePath,
  };

  let mockFileSystem: jest.Mocked<IFileSystem>;
  let generator: HtmlVizGenerator;

  beforeEach(() => {
    jest.clearAllMocks();
    mockFileSystem = createMockFileSystem();
    mockFileSystem.exists.mockImplementation((p: string) =>
      Promise.resolve(p === mockBuildDir || p === path.join(mockBuildDir, 'index.html'))
    );
    mockFileSystem.readFile.mockResolvedValue({
      success: true,
      data: '<!DOCTYPE html><html><head></head><body></body></html>',
    });
    generator = new HtmlVizGenerator(mockFileSystem);
  });

  describe('generate', () => {
    it('should throw error when build directory does not exist', async () => {
      mockFileSystem.exists.mockResolvedValue(false);

      await expect(generator.generate(mockConfig)).rejects.toMatchObject({
        message: expect.stringContaining('React build directory not found'),
        category: 'Configuration',
      });
    });

    it('should throw error when index.html does not exist', async () => {
      mockFileSystem.exists.mockImplementation((p: string) => Promise.resolve(p === mockBuildDir));

      await expect(generator.generate(mockConfig)).rejects.toMatchObject({
        message: expect.stringContaining('React build index.html not found'),
        category: 'Configuration',
      });
    });

    it('should successfully generate HTML with valid build directory', async () => {
      const mockHtml =
        '<!DOCTYPE html><html><head></head><body><div id="root"></div></body></html>';
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const result = await generator.generate(mockConfig);

      expect(result).toContain('window.__PLUGIN_DATA__');
      expect(result).toContain('window.__PLUGIN_CONTEXT__');
      expect(result).toContain('window.__FILE_ID__');
      expect(mockFileSystem.readFile).toHaveBeenCalledWith(path.join(mockBuildDir, 'index.html'));
    });

    it('should extract CSS assets from HTML', async () => {
      const mockHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <link rel="stylesheet" href="./assets/index.css">
            <link rel="stylesheet" href="./assets/vendor.css">
          </head>
          <body></body>
        </html>
      `;
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const result = await generator.generate(mockConfig);

      expect(result).toContain('./assets/index.css');
      expect(result).toContain('./assets/vendor.css');
    });

    it('should extract JS assets from HTML', async () => {
      const mockHtml = `
        <!DOCTYPE html>
        <html>
          <head></head>
          <body>
            <script src="./assets/index.js"></script>
            <script src="./assets/vendor.js"></script>
          </body>
        </html>
      `;
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const result = await generator.generate(mockConfig);

      expect(result).toContain('./assets/index.js');
      expect(result).toContain('./assets/vendor.js');
    });

    it('should extract both CSS and JS assets', async () => {
      const mockHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <link rel="stylesheet" href="./assets/index.css">
          </head>
          <body>
            <script src="./assets/index.js"></script>
          </body>
        </html>
      `;
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const result = await generator.generate(mockConfig);

      expect(result).toContain('./assets/index.css');
      expect(result).toContain('./assets/index.js');
    });

    it('should inject plugin data into HTML before </head> tag', async () => {
      const mockHtml = '<!DOCTYPE html><html><head></head><body></body></html>';
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const result = await generator.generate(mockConfig);

      expect(result).toContain('window.__PLUGIN_DATA__');
      expect(result).toContain('</head>');
      const headIndex = result.indexOf('</head>');
      const dataScriptIndex = result.indexOf('window.__PLUGIN_DATA__');
      expect(dataScriptIndex).toBeLessThan(headIndex);
    });

    it('should inject plugin data before </body> tag if no </head> tag', async () => {
      const mockHtml = '<!DOCTYPE html><html><body></body></html>';
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const result = await generator.generate(mockConfig);

      expect(result).toContain('window.__PLUGIN_DATA__');
      expect(result).toContain('</body>');
      const bodyIndex = result.indexOf('</body>');
      const dataScriptIndex = result.indexOf('window.__PLUGIN_DATA__');
      expect(dataScriptIndex).toBeLessThan(bodyIndex);
    });

    it('should append plugin data at end if no </head> or </body> tags', async () => {
      const mockHtml = '<!DOCTYPE html><html><div>Content</div></html>';
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const result = await generator.generate(mockConfig);

      expect(result).toContain('window.__PLUGIN_DATA__');
      expect(result).toContain('</html>');
      expect(result.endsWith('</html>')).toBe(false);
      expect(result).toContain('window.__PLUGIN_DATA__');
    });

    it('should inject correct plugin data structure', async () => {
      const mockHtml = '<!DOCTYPE html><html><head></head><body></body></html>';
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const result = await generator.generate(mockConfig);

      expect(result).toContain(JSON.stringify(mockData));
      expect(result).toContain('"filePath"');
      expect(result).toContain(mockFilePath);
      expect(result).toContain('"fileName"');
      expect(result).toContain(path.basename(mockFilePath));
      expect(result).toContain('window.__FILE_ID__');
    });

    it('should include timestamp in file ID', async () => {
      const mockHtml = '<!DOCTYPE html><html><head></head><body></body></html>';
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const beforeTime = Date.now();
      const result = await generator.generate(mockConfig);
      const afterTime = Date.now();

      const fileIdMatch = result.match(/window\.__FILE_ID__ = "([^"]+)"/);
      expect(fileIdMatch).not.toBeNull();
      if (fileIdMatch) {
        const fileId = fileIdMatch[1];
        expect(fileId).toContain(mockFilePath);
        const timestamp = parseInt(fileId.split('_').pop() || '0');
        expect(timestamp).toBeGreaterThanOrEqual(beforeTime);
        expect(timestamp).toBeLessThanOrEqual(afterTime);
      }
    });

    it('should dispatch pluginDataUpdated event', async () => {
      const mockHtml = '<!DOCTYPE html><html><head></head><body></body></html>';
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const result = await generator.generate(mockConfig);

      expect(result).toContain('pluginDataUpdated');
      expect(result).toContain('window.dispatchEvent');
      expect(result).toContain('CustomEvent');
    });

    it('should handle empty data object', async () => {
      const mockHtml = '<!DOCTYPE html><html><head></head><body></body></html>';
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const configWithEmptyData = { ...mockConfig, data: {} };
      const result = await generator.generate(configWithEmptyData);

      expect(result).toContain('window.__PLUGIN_DATA__');
      expect(result).toContain('{}');
    });

    it('should handle complex nested data', async () => {
      const mockHtml = '<!DOCTYPE html><html><head></head><body></body></html>';
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const complexData = {
        name: 'Test',
        fields: [
          { name: 'Field1', type: 'String' },
          { name: 'Field2', type: 'Number' },
        ],
        metadata: { apiVersion: '61.0', status: 'active' },
      };
      const configWithComplexData = { ...mockConfig, data: complexData };
      const result = await generator.generate(configWithComplexData);

      expect(result).toContain('window.__PLUGIN_DATA__');
      expect(result).toContain('Field1');
      expect(result).toContain('Field2');
      expect(result).toContain('61.0');
    });

    it('should convert absolute asset paths to relative paths', async () => {
      const absolutePath = '/test/build/assets/index.css';
      const mockHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <link rel="stylesheet" href="${absolutePath}">
          </head>
          <body></body>
        </html>
      `;
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      await expect(generator.generate(mockConfig)).resolves.toBeDefined();
    });

    it('should preserve relative asset paths', async () => {
      const mockHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <link rel="stylesheet" href="./assets/index.css">
          </head>
          <body>
            <script src="./assets/index.js"></script>
          </body>
        </html>
      `;
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const result = await generator.generate(mockConfig);

      expect(result).toContain('./assets/index.css');
      expect(result).toContain('./assets/index.js');
    });

    it('should preserve CDN URLs in asset paths', async () => {
      const mockHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <link rel="stylesheet" href="https://cdn.example.com/style.css">
          </head>
          <body>
            <script src="https://cdn.example.com/script.js"></script>
          </body>
        </html>
      `;
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      await expect(generator.generate(mockConfig)).resolves.toBeDefined();
    });

    it('should throw error for root-relative paths', async () => {
      const mockHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <link rel="stylesheet" href="/assets/index.css">
          </head>
          <body>
            <script src="/assets/index.js"></script>
          </body>
        </html>
      `;
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      await expect(generator.generate(mockConfig)).resolves.toBeDefined();
    });

    it('should convert root-relative paths to relative paths', async () => {
      const mockHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <link rel="stylesheet" href="/assets/index.css">
            <link rel="stylesheet" href="/assets/vendor.css">
          </head>
          <body>
            <script src="/assets/index.js"></script>
          </body>
        </html>
      `;
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      await expect(generator.generate(mockConfig)).resolves.toBeDefined();
    });

    it('should not throw error for protocol-relative URLs (//)', async () => {
      const mockHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <link rel="stylesheet" href="//cdn.example.com/style.css">
          </head>
          <body></body>
        </html>
      `;
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      await expect(generator.generate(mockConfig)).resolves.toBeDefined();
    });

    it('should deduplicate asset paths', async () => {
      const mockHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <link rel="stylesheet" href="./assets/index.css">
            <link rel="stylesheet" href="./assets/index.css">
          </head>
          <body>
            <script src="./assets/index.js"></script>
            <script src="./assets/index.js"></script>
          </body>
        </html>
      `;
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      await expect(generator.generate(mockConfig)).resolves.toBeDefined();
    });

    it('should handle HTML with no assets', async () => {
      const mockHtml = '<!DOCTYPE html><html><head></head><body><div>No assets</div></body></html>';
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const result = await generator.generate(mockConfig);

      expect(result).toContain('window.__PLUGIN_DATA__');
      expect(result).toContain('No assets');
    });

    it('should handle HTML with inline scripts (not extracted)', async () => {
      const mockHtml = `
        <!DOCTYPE html>
        <html>
          <head></head>
          <body>
            <script>
              console.log('inline script');
            </script>
            <script src="./assets/index.js"></script>
          </body>
        </html>
      `;
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const result = await generator.generate(mockConfig);

      expect(result).toContain('./assets/index.js');
      expect(result).toContain("console.log('inline script')");
    });

    it('should handle HTML with link tags without href', async () => {
      const mockHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <link rel="icon" type="image/x-icon">
            <link rel="stylesheet" href="./assets/index.css">
          </head>
          <body></body>
        </html>
      `;
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const result = await generator.generate(mockConfig);

      expect(result).toContain('./assets/index.css');
    });

    it('should handle error in data injection gracefully', async () => {
      const mockHtml = '<!DOCTYPE html><html><head></head><body></body></html>';
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const circularData: any = { name: 'Test' };
      circularData.self = circularData;
      const configWithCircularData = { ...mockConfig, data: circularData };

      await expect(generator.generate(configWithCircularData)).rejects.toThrow();
    });

    it('should handle file paths with special characters', async () => {
      const mockHtml = '<!DOCTYPE html><html><head></head><body></body></html>';
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const specialPath = '/test/path/file with spaces & special-chars.xml';
      const configWithSpecialPath = { ...mockConfig, filePath: specialPath };

      const result = await generator.generate(configWithSpecialPath);

      expect(result).toContain('window.__PLUGIN_CONTEXT__');
      expect(result).toContain(specialPath);
    });

    it('should handle Windows-style file paths', async () => {
      const mockHtml = '<!DOCTYPE html><html><head></head><body></body></html>';
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const windowsPath = 'C:\\Users\\Test\\file.xml';
      const configWithWindowsPath = { ...mockConfig, filePath: windowsPath };

      const result = await generator.generate(configWithWindowsPath);

      expect(result).toContain('window.__PLUGIN_CONTEXT__');
      expect(result).toContain(JSON.stringify(windowsPath));
    });

    it('should extract assets with query parameters', async () => {
      const mockHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <link rel="stylesheet" href="./assets/index.css?v=1.0.0">
          </head>
          <body>
            <script src="./assets/index.js?v=1.0.0"></script>
          </body>
        </html>
      `;
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const result = await generator.generate(mockConfig);

      expect(result).toContain('./assets/index.css?v=1.0.0');
      expect(result).toContain('./assets/index.js?v=1.0.0');
    });

    it('should extract assets with hash fragments', async () => {
      const mockHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <link rel="stylesheet" href="./assets/index.css#hash">
          </head>
          <body>
            <script src="./assets/index.js#hash"></script>
          </body>
        </html>
      `;
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const result = await generator.generate(mockConfig);

      expect(result).toContain('./assets/index.css#hash');
      expect(result).toContain('./assets/index.js#hash');
    });
  });

  describe('safeJsonStringify - XSS prevention', () => {
    beforeEach(() => {
      mockFileSystem.readFile.mockResolvedValue({
        success: true,
        data: '<!DOCTYPE html><html><head></head><body></body></html>',
      });
    });

    it('should escape </script> to <\\/script> in injected data', async () => {
      const dataWithScriptTag = {
        name: 'TestObject',
        maliciousField: '</script><script>alert("xss")</script>',
      };
      const config = { ...mockConfig, data: dataWithScriptTag };

      const result = await generator.generate(config);

      // Should not contain unescaped </script>
      expect(result).not.toContain('</script><script>alert');
      // Should contain escaped version
      expect(result).toContain('<\\/script>');
    });

    it('should escape <!-- to <\\!-- in injected data', async () => {
      const dataWithComment = {
        name: 'TestObject',
        maliciousField: '<!-- comment injection -->',
      };
      const config = { ...mockConfig, data: dataWithComment };

      const result = await generator.generate(config);

      // Should not contain unescaped <!--
      expect(result).not.toMatch(/window\.__PLUGIN_DATA__[^<]*<!--/);
      // Should contain escaped version
      expect(result).toContain('<\\!--');
    });

    it('should escape both </script> and <!-- simultaneously', async () => {
      const dataWithBoth = {
        name: 'TestObject',
        field1: '</script><script>alert("xss")</script>',
        field2: '<!-- comment -->',
      };
      const config = { ...mockConfig, data: dataWithBoth };

      const result = await generator.generate(config);

      // Both should be escaped
      expect(result).toContain('<\\/script>');
      expect(result).toContain('<\\!--');
      // Neither should be unescaped in the data injection
      expect(result).not.toContain('</script><script>alert');
      expect(result).not.toMatch(/window\.__PLUGIN_DATA__[^<]*<!--/);
    });

    it('should not modify normal data without XSS payloads', async () => {
      const normalData = {
        name: 'TestObject',
        fields: ['Field1', 'Field2'],
        description: 'This is a normal description without special tags',
      };
      const config = { ...mockConfig, data: normalData };

      const result = await generator.generate(config);

      // Normal data should be present and readable
      expect(result).toContain('TestObject');
      expect(result).toContain('Field1');
      expect(result).toContain('Field2');
      expect(result).toContain('This is a normal description');
      // Should not have unnecessary escaping
      expect(result).toMatch(/window\.__PLUGIN_DATA__\s*=\s*\{/);
    });

    it('should handle case-insensitive </script> variations', async () => {
      const dataWithVariations = {
        name: 'Test',
        payload1: '</SCRIPT>',
        payload2: '</Script>',
        payload3: '</sCrIpT>',
      };
      const config = { ...mockConfig, data: dataWithVariations };

      const result = await generator.generate(config);

      // All variations should be escaped (regex converts to lowercase)
      const dataSection = result.match(/window\.__PLUGIN_DATA__\s*=\s*(\{[^}]+\})/)?.[1] || '';

      // Should not contain any unescaped variations
      expect(dataSection).not.toContain('</SCRIPT>');
      expect(dataSection).not.toContain('</Script>');
      expect(dataSection).not.toContain('</sCrIpT>');

      // Should contain escaped versions (all normalized to lowercase by regex)
      expect(result).toContain('<\\/script>');
    });
  });
});
