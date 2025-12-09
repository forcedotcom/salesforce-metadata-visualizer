/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as fs from 'fs';
import * as path from 'path';

/**
 * Configuration for generating HTML from React build output
 */
export interface HtmlVizConfig {
  /** Path to React build output directory (contains index.html and assets/) */
  buildDir: string;

  /** Plugin identifier */
  pluginId: string;

  /** Plugin data to inject into React app */
  data: any;

  /** File path being visualized */
  filePath: string;
}

/**
 * Utility for generating HTML from React build output
 *
 * Plugin teams use this in their render() method to generate HTML from pre-built React apps.
 * Similar to how Handlebars plugins use Handlebars.compile().
 *
 * @example
 * ```typescript
 * async render(data: MyData, filePath: string): Promise<string> {
 *   const reactBuildDir = path.join(__dirname, 'ui');
 *   return HtmlVizGenerator.generate({
 *     buildDir: reactBuildDir,
 *     pluginId: 'my-plugin',
 *     data,
 *     filePath,
 *   });
 * }
 * ```
 */
export class HtmlVizGenerator {
  /**
   * Generate HTML from React build output
   *
   * Reads React build index.html, extracts asset references, injects plugin data,
   * and returns HTML string with relative asset paths.
   *
   * @param config Configuration for HTML generation
   * @returns HTML string ready for webview rendering
   */
  static generate(config: HtmlVizConfig): string {
    const { buildDir, pluginId, data, filePath } = config;

    // Validate build directory exists
    if (!fs.existsSync(buildDir)) {
      throw new Error(
        `React build directory not found: ${buildDir}. ` +
          `Ensure React app is built and output is in ${buildDir}`
      );
    }

    // Read React build index.html
    const indexPath = path.join(buildDir, 'index.html');
    if (!fs.existsSync(indexPath)) {
      throw new Error(
        `React build index.html not found: ${indexPath}. ` +
          `Ensure React app build output includes index.html`
      );
    }

    let html = fs.readFileSync(indexPath, 'utf-8');

    // Extract asset references
    const assets = this.extractAssets(html, buildDir);

    // Validate asset paths are relative (fail fast if Vite config is wrong)
    this.validateAssetPaths(assets, pluginId);

    // Inject plugin data into HTML
    html = this.injectPluginData(html, data, filePath);

    return html;
  }

  /**
   * Extract asset references (CSS and JS) from HTML
   */
  private static extractAssets(html: string, buildDir: string): { css: string[]; js: string[] } {
    const assets = { css: [] as string[], js: [] as string[] };

    // Extract CSS links
    const cssRegex = /<link[^>]*href=["']([^"']+\.css[^"']*)["'][^>]*>/gi;
    let match;
    while ((match = cssRegex.exec(html)) !== null) {
      const href = match[1];
      // Convert to relative path if needed
      const relativePath = this.toRelativePath(href, buildDir);
      if (relativePath && !assets.css.includes(relativePath)) {
        assets.css.push(relativePath);
      }
    }

    // Extract JS scripts
    const jsRegex = /<script[^>]*src=["']([^"']+\.js[^"']*)["'][^>]*><\/script>/gi;
    while ((match = jsRegex.exec(html)) !== null) {
      const src = match[1];
      // Convert to relative path if needed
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
  private static toRelativePath(assetPath: string, buildDir: string): string {
    // If already relative, return as-is
    if (!path.isAbsolute(assetPath) && !assetPath.startsWith('http')) {
      return assetPath;
    }

    // If absolute path, convert to relative
    if (path.isAbsolute(assetPath)) {
      return path.relative(buildDir, assetPath);
    }

    // If URL, return as-is (CDN assets)
    return assetPath;
  }

  /**
   * Inject plugin data into HTML
   *
   * Injects data into window.__PLUGIN_DATA__ and window.__PLUGIN_CONTEXT__
   * so React app can access it at runtime.
   *
   * Also adds a unique timestamp to force React re-initialization when switching files.
   */
  private static injectPluginData(html: string, data: any, filePath: string): string {
    // Add timestamp to force React to re-initialize when switching files
    const timestamp = Date.now();
    const fileId = `${filePath}_${timestamp}`;
    const fileName = path.basename(filePath);

    const dataScript = `
      <script>
        // Set plugin data IMMEDIATELY (before React scripts execute)
        // This ensures data is available when React app initializes
        // Use synchronous script execution (no IIFE needed, but wrap to avoid scope issues)
        (function() {
          try {
            window.__PLUGIN_DATA__ = ${JSON.stringify(data)};
            window.__PLUGIN_CONTEXT__ = ${JSON.stringify({
              filePath,
              fileName,
              theme: 'light', // Default theme, can be enhanced later if needed
            })};
            window.__FILE_ID__ = ${JSON.stringify(fileId)};
            
            // Mark data as ready (set synchronously)
            window.__PLUGIN_DATA_READY__ = true;
            
            // Dispatch custom event to notify React app of data change
            if (typeof window !== 'undefined' && window.dispatchEvent) {
              window.dispatchEvent(new CustomEvent('pluginDataUpdated', { detail: { fileId } }));
            }
          } catch (error) {
            console.error('[HtmlVizGenerator] Error injecting plugin data:', error);
            window.__PLUGIN_DATA_ERROR__ = error.message || String(error);
          }
        })();
      </script>
    `;

    // Inject before closing </head> tag, or before </body> if no </head>
    // Prefer </head> so data is available before scripts execute
    if (html.includes('</head>')) {
      return html.replace('</head>', `${dataScript}</head>`);
    } else if (html.includes('</body>')) {
      return html.replace('</body>', `${dataScript}</body>`);
    } else {
      // No head or body tags, append at end
      return html + dataScript;
    }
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
  private static validateAssetPaths(
    assets: { css: string[]; js: string[] },
    pluginId: string
  ): void {
    const allAssets = [...assets.css, ...assets.js];
    const rootRelative = allAssets.filter((path) => path.startsWith('/') && !path.startsWith('//'));

    if (rootRelative.length > 0) {
      throw new Error(
        `React build for plugin "${pluginId}" contains root-relative paths: ${rootRelative.join(', ')}. ` +
          `This indicates incorrect Vite configuration. ` +
          `Ensure vite.config.ts has \`base: './'\` for webview compatibility. ` +
          `Root-relative paths will not work in VS Code webviews.`
      );
    }
  }
}
