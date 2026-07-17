#!/usr/bin/env node

/*
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 */

/**
 * Build-time helper: bundles plugin React builds and the platform CSS into
 * the adapter's own dist/. After this script runs, the adapter has zero
 * runtime dependency on @salesforce/metadata-plugins — its
 * BundledPluginAssetReader reads exclusively from paths under dist/.
 *
 * Mirrors the VS Code adapter's webpack CopyPlugin block, but as a small
 * standalone script (the adapter doesn't bundle with webpack).
 *
 *   dist/plugins/<pluginId>/ui/index.html        ← from @salesforce/metadata-plugins
 *   dist/plugins/<pluginId>/ui/assets/...
 *   dist/design-system/platform.css              ← from @salesforce/metadata-core-sdk
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require_ = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const adapterRoot = path.resolve(here, '..');
const distRoot = path.join(adapterRoot, 'dist');

async function main() {
  await fs.mkdir(distRoot, { recursive: true });

  // 1. Copy each plugin's ui/ subtree into dist/plugins/<id>/ui/.
  //
  // We resolve @salesforce/metadata-plugins from the workspace's hoisted
  // node_modules. The package is declared in the monorepo's ROOT
  // package.json devDependencies, NOT in this adapter's package.json —
  // mirroring how packages/visualizer-vscode-ext/webpack.config.mjs locates
  // it. This keeps the adapter's own dep tree free of any plugins
  // reference (its package.json shows zero plugins-package mentions).
  let pluginsPkgEntry;
  try {
    pluginsPkgEntry = require_.resolve('@salesforce/metadata-plugins/package.json');
  } catch (err) {
    throw new Error(
      'Cannot resolve @salesforce/metadata-plugins.\n' +
      'The adapter expects it to be installed at the workspace root (it is\n' +
      'a devDependency of the monorepo). Run `npm install` at the repo root\n' +
      'before building this package.'
    );
  }
  const pluginsPkgRoot = path.dirname(pluginsPkgEntry);
  const pluginsSrc = path.join(pluginsPkgRoot, 'dist', 'plugins');

  let pluginEntries;
  try {
    pluginEntries = await fs.readdir(pluginsSrc, { withFileTypes: true });
  } catch (err) {
    console.error(
      `[metadata-visualizer-web] Failed to read plugins source dir at ${pluginsSrc}.\n` +
      `Make sure @salesforce/metadata-plugins is installed and built.`
    );
    throw err;
  }

  const distPluginsRoot = path.join(distRoot, 'plugins');
  await fs.mkdir(distPluginsRoot, { recursive: true });

  let copied = 0;
  for (const entry of pluginEntries) {
    if (!entry.isDirectory()) continue;
    const fromUi = path.join(pluginsSrc, entry.name, 'ui');
    if (!(await exists(fromUi))) {
      console.log(`[metadata-visualizer-web] skipped ${entry.name} (no ui/ dir)`);
      continue;
    }
    const toUi = path.join(distPluginsRoot, entry.name, 'ui');
    await copyRecursive(fromUi, toUi);
    console.log(`[metadata-visualizer-web] copied plugin: ${entry.name}`);
    copied++;
  }

  if (copied === 0) {
    throw new Error(`No plugin UIs were copied. Plugins source dir: ${pluginsSrc}`);
  }

  // 2. Copy core-sdk's design-system platform CSS into dist/design-system/platform.css.
  const dsEntry = require_.resolve('@salesforce/metadata-core-sdk/design-system');
  const dsDir = path.dirname(dsEntry);
  // Today the file is named vscode-design-system.css (placeholder rename
  // is a plugins-team backlog item). On the wire we always serve it as
  // platform.css — that's the contract from the @dist/ rewrite step.
  const cssSrc = path.join(dsDir, 'vscode-design-system.css');
  const cssDistDir = path.join(distRoot, 'design-system');
  await fs.mkdir(cssDistDir, { recursive: true });
  await fs.copyFile(cssSrc, path.join(cssDistDir, 'platform.css'));
  console.log('[metadata-visualizer-web] copied design-system/platform.css');

  // 3. Copy each authored theme sheet (e.g. light-design-system.css) that core-sdk
  // composed into its dist/. These are served as-is when a caller requests a theme
  // via visualizeMetadata(pluginId, { theme }). We exclude vscode-design-system.css
  // because it is the source of platform.css (already copied above), not a theme.
  const allDsFiles = await fs.readdir(dsDir);
  const themeSheets = allDsFiles.filter(
    (f) => f.endsWith('-design-system.css') && f !== 'vscode-design-system.css'
  );
  for (const sheet of themeSheets) {
    await fs.copyFile(path.join(dsDir, sheet), path.join(cssDistDir, sheet));
    console.log(`[metadata-visualizer-web] copied design-system/${sheet}`);
  }

  // Fail the build loudly if the catalog advertises a theme whose composed sheet
  // is absent. Without this, a caller requesting a "valid" theme would get a
  // runtime 500 from the asset reader (ENOENT) instead of a build-time error.
  const { DESIGN_SYSTEM_THEMES, designSystemCssFileName } = await import(
    '@salesforce/metadata-core-sdk/design-system'
  );
  const copiedThemeSheets = new Set(themeSheets);
  const missing = DESIGN_SYSTEM_THEMES.map((t) => designSystemCssFileName(t)).filter(
    (name) => !copiedThemeSheets.has(name)
  );
  if (missing.length > 0) {
    throw new Error(
      `Theme catalog advertises ${missing.join(', ')} but core-sdk's dist did not ` +
        `provide the composed sheet(s). Build core-sdk (which composes themes into its ` +
        `dist/) before this package.`
    );
  }
}

async function exists(p) {
  try {
    await fs.stat(p);
    return true;
  } catch {
    return false;
  }
}

async function copyRecursive(from, to) {
  await fs.mkdir(to, { recursive: true });
  const items = await fs.readdir(from, { withFileTypes: true });
  for (const it of items) {
    const f = path.join(from, it.name);
    const t = path.join(to, it.name);
    if (it.isDirectory()) await copyRecursive(f, t);
    else await fs.copyFile(f, t);
  }
}

main().catch((err) => {
  console.error('[metadata-visualizer-web] copy-plugin-assets failed:', err);
  process.exit(1);
});
