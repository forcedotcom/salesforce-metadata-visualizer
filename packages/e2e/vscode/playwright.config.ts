/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { defineConfig } from '@playwright/test';

/**
 * The VS Code lane: the extension in a real VS Code, driven through Electron.
 *
 * It has its own config on purpose. VS Code opens a real window, so it must
 * never run by accident: the web lane's config does not know about it, and
 * only `npm run test:e2e:vscode` points at this file. CI wraps that in
 * `xvfb-run`, so no window shows there; locally the dev sees one.
 *
 * `vscode-setup` runs first (it downloads VS Code); `vscode` depends on it.
 */
export default defineConfig({
  outputDir: './test-results',
  forbidOnly: !!process.env.CI,
  // One CI retry, for its trace. A test that passes only on retry still fails the run.
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: !!process.env.CI,
  // One worker means one VS Code, launched once and reused by every test.
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: './playwright-report' }]],
  projects: [
    {
      name: 'vscode-setup',
      testDir: './setup',
      testMatch: '**/*.setup.ts',
    },
    {
      name: 'vscode',
      testDir: './specs',
      testMatch: '**/*.e2e.ts',
      dependencies: ['vscode-setup'],
      // Real VS Code is slower than a browser page: activation, webview boot, heavy bundles.
      timeout: 90_000,
      expect: { timeout: 20_000 },
    },
  ],
});
