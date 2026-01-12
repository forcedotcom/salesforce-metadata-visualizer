#!/usr/bin/env node

/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 */

const { build } = require('esbuild');
const fs = require('fs');
const path = require('path');

/**
 * Build CSS files for the design system
 * Generates both minified and unminified versions with source maps
 */
async function buildCSS() {
  const sourceDir = path.resolve(__dirname, '../src/sdk/design-system');
  const outputDir = path.resolve(__dirname, '../dist/sdk/design-system');
  const cssFile = path.join(sourceDir, 'vscode-design-system.css');
  const readmeFile = path.join(sourceDir, 'README.md');

  // Ensure output directory exists
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  try {
    console.log('🎨 Building design system CSS...');

    // Build unminified version (development)
    await build({
      entryPoints: [cssFile],
      outfile: path.join(outputDir, 'vscode-design-system.css'),
      bundle: false,
      minify: false,
      sourcemap: true,
      loader: { '.css': 'css' },
      target: ['es2020'],
      format: 'esm',
      write: true,
      logLevel: 'info'
    });

    // Build minified version (production)
    await build({
      entryPoints: [cssFile],
      outfile: path.join(outputDir, 'vscode-design-system.min.css'),
      bundle: false,
      minify: true,
      sourcemap: true,
      loader: { '.css': 'css' },
      target: ['es2020'],
      format: 'esm',
      write: true,
      logLevel: 'info'
    });

    // Copy README.md
    fs.copyFileSync(readmeFile, path.join(outputDir, 'README.md'));

    // Display file sizes
    const unminifiedStats = fs.statSync(path.join(outputDir, 'vscode-design-system.css'));
    const minifiedStats = fs.statSync(path.join(outputDir, 'vscode-design-system.min.css'));

    console.log('✅ CSS build completed successfully!');
    console.log(`   📄 Unminified: ${formatBytes(unminifiedStats.size)}`);
    console.log(`   🗜️  Minified:   ${formatBytes(minifiedStats.size)} (${Math.round((1 - minifiedStats.size / unminifiedStats.size) * 100)}% reduction)`);
    console.log(`   📋 README.md copied`);

  } catch (error) {
    console.error('❌ CSS build failed:', error);
    process.exit(1);
  }
}

/**
 * Format bytes to human-readable string
 */
function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// Run if called directly
if (require.main === module) {
  buildCSS().catch(error => {
    console.error('❌ Build failed:', error);
    process.exit(1);
  });
}

module.exports = { buildCSS };