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
 * `vscode-helpers` tests the harness itself in plain Node: no VS Code, no setup.
 */
export default defineConfig({
  outputDir: './test-results',
  forbidOnly: !!process.env.CI,
  // One retry, local and CI. Real VS Code has its own races; a test that passes on retry
  // passes the run, and the report marks it flaky.
  retries: 1,
  // One worker means one VS Code, launched once and reused by every test.
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: './playwright-report' }]],
  projects: [
    {
      name: 'vscode-helpers',
      testDir: './helpers/__tests__',
      testMatch: '**/*.test.ts',
    },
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
      timeout: 120_000,
      expect: { timeout: 30_000 },
    },
  ],
});
