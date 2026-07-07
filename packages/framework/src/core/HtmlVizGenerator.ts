/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { type IFileSystem, ErrorBuilder, ErrorCategory } from '@salesforce/metadata-core-sdk';

/**
 * Configuration for generating HTML from React build output
 */
export interface HtmlVizConfig {
  /** Path to React build output directory (contains index.html and assets/) */
  buildDir: string;

  /** Plugin identifier */
  pluginId: string;
}

/**
 * Service for generating HTML from React build output.
 *
 * Requires IFileSystem at construction time only; all file and path operations
 * use the injected fileSystem (no direct Node fs/path).
 */
export class HtmlVizGenerator {
  /**
   * @param fileSystem Platform file system (e.g. from IPlatformContext.fileSystem). Required only at construction.
   */
  constructor(private readonly fileSystem: IFileSystem) {
    if (!fileSystem) {
      throw ErrorBuilder.create()
        .category(ErrorCategory.Configuration)
        .message('fileSystem is required')
        .build();
    }
  }

  /**
   * Generate HTML from React build output
   *
   * Reads React build index.html, extracts asset references,
   * and returns HTML string with relative asset paths.
   *
   * @param config Configuration for HTML generation (buildDir, pluginId)
   * @returns Promise of HTML string ready for webview rendering
   */
  async generate(config: HtmlVizConfig): Promise<string> {
    const { buildDir, pluginId } = config;

    // Validate build directory exists
    if (!(await this.fileSystem.exists(buildDir))) {
      throw ErrorBuilder.create()
        .category(ErrorCategory.Configuration)
        .message(
          `React build directory not found: ${buildDir}. ` +
            `Ensure React app is built and output is in ${buildDir}`
        )
        .build();
    }

    // Read React build index.html
    const indexPath = this.fileSystem.join(buildDir, 'index.html');
    if (!(await this.fileSystem.exists(indexPath))) {
      throw ErrorBuilder.create()
        .category(ErrorCategory.Configuration)
        .message(
          `React build index.html not found: ${indexPath}. ` +
            `Ensure React app build output includes index.html`
        )
        .build();
    }

    const result = await this.fileSystem.readFile(indexPath);
    if (!result.success || result.data === undefined) {
      const msg =
        result.error instanceof Error ? result.error.message : 'Failed to read index.html';
      throw ErrorBuilder.create().category(ErrorCategory.Configuration).message(msg).build();
    }
    const html = result.data;

    // Extract asset references
    const assets = this.extractAssets(html, buildDir);

    // Validate asset paths are relative (fail fast if Vite config is wrong)
    this.validateAssetPaths(assets, pluginId);

    return html;
  }

  /**
   * Extract asset references (CSS and JS) from HTML
   */
  private extractAssets(html: string, buildDir: string): { css: string[]; js: string[] } {
    const assets = { css: [] as string[], js: [] as string[] };

    // Extract CSS links
    const cssRegex = /<link[^>]*href=["']([^"']+\.css[^"']*)["'][^>]*>/gi;
    let match;
    while ((match = cssRegex.exec(html)) !== null) {
      const href = match[1];
      const relativePath = this.toRelativePath(href, buildDir);
      if (relativePath && !assets.css.includes(relativePath)) {
        assets.css.push(relativePath);
      }
    }

    // Extract JS scripts
    const jsRegex = /<script[^>]*src=["']([^"']+\.js[^"']*)["'][^>]*><\/script>/gi;
    while ((match = jsRegex.exec(html)) !== null) {
      const src = match[1];
      const relativePath = this.toRelativePath(src, buildDir);
      if (relativePath && !assets.js.includes(relativePath)) {
        assets.js.push(relativePath);
      }
    }

    return assets;
  }

  /**
   * Convert asset path to relative path from build directory
   */
  private toRelativePath(assetPath: string, buildDir: string): string {
    // If already relative, return as-is
    if (!this.fileSystem.isAbsolute(assetPath) && !assetPath.startsWith('http')) {
      return assetPath;
    }

    // If absolute path, convert to relative
    if (this.fileSystem.isAbsolute(assetPath)) {
      return this.fileSystem.relative(buildDir, assetPath);
    }

    return assetPath;
  }

  /**
   * Validate asset paths are relative
   *
   * Fails fast if React build contains root-relative paths, which indicates
   * incorrect Vite configuration. Vite should be configured with `base: './'`
   * to generate relative paths for webview compatibility.
   *
   * @param assets Extracted asset paths
   * @param pluginId Plugin identifier for error message
   * @throws Error if root-relative paths are found
   */
  private validateAssetPaths(assets: { css: string[]; js: string[] }, pluginId: string): void {
    const allAssets = [...assets.css, ...assets.js];
    const rootRelative = allAssets.filter(
      (assetPath) => assetPath.startsWith('/') && !assetPath.startsWith('//')
    );

    if (rootRelative.length > 0) {
      throw ErrorBuilder.create()
        .category(ErrorCategory.Configuration)
        .message(
          `React build for plugin "${pluginId}" contains root-relative paths: ${rootRelative.join(', ')}. ` +
            `This indicates incorrect Vite configuration. ` +
            `Ensure vite.config.ts has \`base: './'\` for webview compatibility. ` +
            `Root-relative paths will not work in VS Code webviews.`
        )
        .build();
    }
  }
}
