/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — the specs' `test`.
 *
 * Playwright's `test`, extended with:
 *   engine — one real engine per worker, disposed when the worker ends. The
 *            specs only read from it, so tests can share it.
 *   serve  — start a harness for one bundle + data payload. Every harness a
 *            test starts is closed after it, pass or fail.
 */
/* eslint-disable no-empty-pattern */
import { test as base } from '@playwright/test';
import type { WebVisualizationEngine } from '@salesforce/metadata-visualizer-web';
import { createEngine, startHarness, type Harness } from './engine-harness.js';

export type Serve = (init: Parameters<typeof startHarness>[0]) => Promise<Harness>;

export const test = base.extend<{ serve: Serve }, { engine: WebVisualizationEngine }>({
  engine: [
    async ({}, use) => {
      const engine = await createEngine();
      await use(engine);
      engine.dispose();
    },
    { scope: 'worker' },
  ],
  serve: async ({}, use) => {
    const started: Harness[] = [];
    await use(async (init) => {
      const harness = await startHarness(init);
      started.push(harness);
      return harness;
    });
    await Promise.all(started.map((h) => h.close()));
  },
});

export { expect } from '@playwright/test';
