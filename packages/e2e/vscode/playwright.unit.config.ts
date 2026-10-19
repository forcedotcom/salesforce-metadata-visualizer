/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { defineConfig } from '@playwright/test';

/**
 * Unit tests for the VS Code lane's helpers (no VS Code, no display, no network).
 * Run by `npm run test:unit:vscode`.
 */
export default defineConfig({
  testDir: './unit',
  testMatch: '**/*.unit.ts',
  outputDir: './test-results-unit',
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
});
