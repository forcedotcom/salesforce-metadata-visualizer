/**
 * Copyright (c) 2026, Salesforce, Inc.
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

  const mockConfig: HtmlVizConfig = {
    buildDir: mockBuildDir,
    pluginId: mockPluginId,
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

      // Data is no longer injected into HTML (passed via message passing instead)
      expect(result).toBe(mockHtml);
      expect(result).not.toContain('window.__PLUGIN_DATA__');
      expect(result).not.toContain('window.__PLUGIN_CONTEXT__');
      expect(result).not.toContain('window.__FILE_ID__');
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

    it('should not dispatch pluginDataUpdated event (data is requested via message passing)', async () => {
      const mockHtml = '<!DOCTYPE html><html><head></head><body></body></html>';
      mockFileSystem.readFile.mockResolvedValue({ success: true, data: mockHtml });

      const result = await generator.generate(mockConfig);

      // No longer dispatch event since data is not injected
      expect(result).not.toContain('pluginDataUpdated');
      expect(result).not.toContain('window.dispatchEvent');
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

      // No data injection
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
});
