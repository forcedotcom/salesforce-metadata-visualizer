/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { defineConfig, devices } from '@playwright/test';

/**
 * Seam + round-trip suite for the web visualization engine. Tests share one
 * engine per worker, and each starts its own `node:http` harness on an
 * ephemeral port (see helpers/engine-test), so there is no shared webServer here.
 */
export default defineConfig({
  testDir: './specs',
  testMatch: '**/*.e2e.ts',
  outputDir: './test-results',
  forbidOnly: !!process.env.CI,
  // One CI retry, for its trace. A test that passes only on retry still fails
  // the run: a flaky trust guard is a broken one.
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: !!process.env.CI,
  // Serial: the suite takes ~3s, and one worker means one shared engine.
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: './playwright-report' }]],
  use: {
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'web', use: { ...devices['Desktop Chrome'] } }],
});
