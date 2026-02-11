#!/usr/bin/env node

/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 */

/**
 * Design System CSS Builder
 *
 * Builds platform-specific CSS files for the metadata visualizer design system.
 *
 * Usage:
 *   node build-css.js                    # Build all platform chunks (default)
 *   node build-css.js --dev              # Build single platform for development (default platform)
 *   node build-css.js --dev vscode       # Build single platform for development (vscode)
 *   node build-css.js --dev --platform vscode  # Alternative syntax for dev builds
 *
 * Output:
 *   Default: chunks/vscode.css, chunks/vscode.min.css, chunks/default.css, chunks/default.min.css
 *   Dev mode: Single platform CSS file in main directory
 */

import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Available platform targets
 */
const PLATFORMS = {
  vscode: 'vscode-design-system.css',
  default: 'default-design-system.css'
};

/**
 * Build CSS files for the design system with platform-specific targeting
 * Generates both minified and unminified versions with source maps
 *
 * @param {string} [targetPlatform] - Target platform ('vscode', 'default')
 * @param {string} [outputFileName] - Custom output filename (optional)
 */
export async function buildCSS(targetPlatform = 'default', outputFileName = null) {
  const sourceDir = path.resolve(__dirname, '../src/sdk/design-system');
  const outputDir = path.resolve(__dirname, '../dist/sdk/design-system');

  // Validate platform
  if (!PLATFORMS[targetPlatform]) {
    console.error(`❌ Invalid platform "${targetPlatform}". Available platforms: ${Object.keys(PLATFORMS).join(', ')}`);
    process.exit(1);
  }

  const sourceCssFile = path.join(sourceDir, PLATFORMS[targetPlatform]);

  if (!fs.existsSync(sourceCssFile)) {
    console.error(`❌ Source CSS file not found: ${sourceCssFile}`);
    process.exit(1);
  }

  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  try {
    console.log(`🎨 Building design system CSS for platform: ${targetPlatform}${outputFileName ? ` (${outputFileName})` : ''}`);

    // Determine output file names
    const mainOutputFile = outputFileName || 'styles.css';
    const minifiedOutputFile = outputFileName
      ? outputFileName.replace('.css', '.min.css')
      : 'styles.min.css';

    // Build unminified version
    await build({
      entryPoints: [sourceCssFile],
      outfile: path.join(outputDir, mainOutputFile),
      bundle: false,
      minify: false,
      sourcemap: true,
      loader: { '.css': 'css' },
      target: ['es2020'],
      format: 'esm',
      write: true,
      logLevel: outputFileName ? 'silent' : 'info'
    });

    // Build minified version
    await build({
      entryPoints: [sourceCssFile],
      outfile: path.join(outputDir, minifiedOutputFile),
      bundle: false,
      minify: true,
      sourcemap: true,
      loader: { '.css': 'css' },
      target: ['es2020'],
      format: 'esm',
      write: true,
      logLevel: 'silent'
    });

    const unminifiedStats = fs.statSync(path.join(outputDir, mainOutputFile));
    const minifiedStats = fs.statSync(path.join(outputDir, minifiedOutputFile));

    if (!outputFileName) {
      // Only show detailed output for main build, not chunks
      console.log('✅ CSS build completed successfully!');
      console.log(`   🎯 Platform:    ${targetPlatform}`);
      console.log(`   📄 Unminified: ${formatBytes(unminifiedStats.size)}`);
      console.log(`   🗜️  Minified:   ${formatBytes(minifiedStats.size)} (${Math.round((1 - minifiedStats.size / unminifiedStats.size) * 100)}% reduction)`);
    }

    return {
      platform: targetPlatform,
      outputFile: mainOutputFile,
      unminifiedSize: unminifiedStats.size,
      minifiedSize: minifiedStats.size
    };

  } catch (error) {
    console.error('❌ CSS build failed:', error);
    process.exit(1);
  }
}

/**
 * Build all platform CSS files as chunks
 * Creates chunks/ directory with all platform-specific CSS files
 */
export async function buildAllPlatformChunks() {
  const outputDir = path.resolve(__dirname, '../dist/sdk/design-system');
  const chunksDir = path.join(outputDir, 'chunks');

  // Ensure chunks directory exists
  if (!fs.existsSync(chunksDir)) {
    fs.mkdirSync(chunksDir, { recursive: true });
  }

  console.log('🏗️  Building all platform CSS chunks...');

  const results = [];
  for (const platform of Object.keys(PLATFORMS)) {
    const chunkFile = `chunks/${platform}.css`;
    const result = await buildCSS(platform, chunkFile);
    results.push(result);
    console.log(`   ✓ ${platform}.css (${formatBytes(result.unminifiedSize)})`);
  }


  const totalSize = results.reduce((sum, r) => sum + r.unminifiedSize, 0);
  console.log(`\n✅ All platform chunks built successfully!`);
  console.log(`   📦 Total size: ${formatBytes(totalSize)}`);
  console.log(`   📁 Chunks: ${results.length} platforms`);

  return results;
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  // Parse command line arguments
  const args = process.argv.slice(2);

  // Default to building all platform chunks (new default behavior)
  let buildChunks = true;
  let targetPlatform = 'default';

  // Look for --dev flag (development mode - single platform build)
  if (args.includes('--dev')) {
    buildChunks = false;

    // Look for --platform flag for dev builds
    const platformIndex = args.indexOf('--platform');
    if (platformIndex !== -1 && args[platformIndex + 1]) {
      targetPlatform = args[platformIndex + 1];
    }

    // Also check for direct platform name as argument (e.g., node build-css.js --dev vscode)
    const nonFlagArgs = args.filter(arg => !arg.startsWith('--'));
    if (nonFlagArgs.length > 0 && Object.keys(PLATFORMS).includes(nonFlagArgs[0])) {
      targetPlatform = nonFlagArgs[0];
    }
  }

  // Execute appropriate build function
  const buildFunction = buildChunks ? buildAllPlatformChunks : () => buildCSS(targetPlatform);

  buildFunction().catch(error => {
    console.error('❌ Build failed:', error);
    process.exit(1);
  });
}
