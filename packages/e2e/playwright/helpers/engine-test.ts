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
 *   workspace — a temp copy of the fixture workspace with its own real engine,
 *            for tests that edit files on disk. Engine disposed and copy
 *            deleted after the test.
 *   serve  — start a harness for one bundle + data payload. Every harness a
 *            test starts is closed after it, pass or fail.
 *   context — watches every page the test opens: a passing test fails on a
 *            page error, console error, crash or PLUGIN_ERROR, unless the
 *            test's `allowedErrors` (option, default none) matches it.
 *            `expectedErrors` (option, default none) must each match a caught
 *            error, and their matches are allowed too.
 *            Node-only tests don't use a browser, so they skip this.
 */
/* eslint-disable no-empty-pattern */
import { mkdtemp, cp, rm, writeFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test as base, expect, type Page } from '@playwright/test';
import {
  createWebVisualizationEngine,
  type WebVisualizationEngine,
} from '@salesforce/metadata-visualizer-web';
import { createEngine, startHarness, FIXTURE_ROOT, type Harness } from './engine-harness.js';
import { NodeFileSystem } from './node-file-system.js';

export type Serve = (init: Parameters<typeof startHarness>[0]) => Promise<Harness>;

/** A private, writable copy of the fixture workspace with its own engine. */
export type Workspace = {
  engine: WebVisualizationEngine;
  /** Absolute path of a file given relative to `force-app/main/default`. */
  file: (relative: string) => string;
  /** Write (or overwrite) a file given relative to `force-app/main/default`. Must stay inside the copy. */
  write: (relative: string, content: string) => Promise<void>;
  /** Delete a file given relative to `force-app/main/default`. Must stay inside the copy. */
  remove: (relative: string) => Promise<void>;
};

export const test = base.extend<
  { serve: Serve; workspace: Workspace; allowedErrors: RegExp[]; expectedErrors: RegExp[] },
  { engine: WebVisualizationEngine }
>({
  /** Errors a test expects (matched against "pageerror: …" / "console: …" / "crash" / "PLUGIN_ERROR: {json}"). */
  allowedErrors: [[], { option: true }],
  /** Errors that must be caught (same format). Used by the check's own self-tests. */
  expectedErrors: [[], { option: true }],
  // A plugin error boundary still renders something, so a visible view is no
  // proof of a good render. Every page in the test's context (the default
  // `page` and any `context.newPage()`) is watched: the test fails on an
  // uncaught page error, a console error, a crash, or a PLUGIN_ERROR the
  // bundle posted to parent.html, unless `allowedErrors` matches it. Checked only when the
  // test passed, so a real failure isn't buried.
  context: async ({ context, allowedErrors, expectedErrors }, use, testInfo) => {
    const errors: string[] = [];
    const watch = (page: Page) => {
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('crash', () => errors.push('crash'));
      page.on('console', (m) => {
        if (m.type() === 'error') {
          errors.push(`console: ${m.text()}`);
        }
      });
    };
    // Live, not read at teardown: a page that closed or crashed still reports.
    await context.exposeBinding('__mvOnPluginError', (_source, m: unknown) => {
      errors.push(`PLUGIN_ERROR: ${JSON.stringify(m)}`);
    });
    context.pages().forEach(watch);
    context.on('page', watch);
    await use(context);
    if (testInfo.status !== 'passed') {
      return;
    }
    const missing = expectedErrors.filter((re) => !errors.some((e) => re.test(e)));
    expect(missing.map(String), 'expected errors not caught').toEqual([]);
    const ok = [...allowedErrors, ...expectedErrors];
    expect(errors.filter((e) => !ok.some((re) => re.test(e)))).toEqual([]);
  },
  engine: [
    async ({}, use) => {
      const engine = await createEngine();
      await use(engine);
      engine.dispose();
    },
    { scope: 'worker' },
  ],
  workspace: async ({}, use) => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'mv-e2e-'));
    let engine: WebVisualizationEngine | undefined;
    try {
      await cp(FIXTURE_ROOT, root, { recursive: true });
      const created = await createWebVisualizationEngine({ fileSystem: new NodeFileSystem(root) });
      engine = created;
      const file = (relative: string) => path.join(root, 'force-app/main/default', relative);
      // Reads may probe outside the workspace (e.g. a '../' path no plugin handles);
      // writes and deletes never leave the temp copy.
      const inside = (relative: string) => {
        const resolved = file(relative);
        if (!resolved.startsWith(root + path.sep)) {
          throw new Error(`refusing to touch ${resolved}: outside ${root}`);
        }
        return resolved;
      };
      await use({
        engine: created,
        file,
        write: async (relative, content) => {
          const target = inside(relative);
          await mkdir(path.dirname(target), { recursive: true });
          await writeFile(target, content);
        },
        remove: async (relative) => rm(inside(relative), { force: true }),
      });
    } finally {
      engine?.dispose();
      await rm(root, { recursive: true, force: true });
    }
  },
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

export { expect };
