/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — the VS Code specs' `test`.
 *
 * Playwright's `test`, extended with:
 *   session   — one VS Code per worker (launched once, closed when the worker ends).
 *   app, page — the Electron app and its window. Replaces Playwright's browser page.
 *   probe     — talks to the extension host (see probe.ts).
 *   workspace — the fixture workspace copy. Files a test writes are restored (or removed, if new) after it.
 *   gate      — auto: every test is reset after it (editors, notifications, settings), and
 *               a passing test fails on a webview page error or console error, or on a fixture file it left changed, unless
 *               `allowedErrors` matches it. `expectedErrors` must each be caught.
 *               The workbench has its own noise; only errors from the webview count.
 */
/* eslint-disable no-empty-pattern */
import fs from 'node:fs';
import path from 'node:path';
import { test as base, expect, type ElectronApplication, type Page } from '@playwright/test';
import { FIXTURE_ROOT } from '../../shared/plugin-cases.js';
import { createErrorGate, type ErrorGate, type RawError } from '../../shared/error-gate.js';
import { launchVSCode, type Session } from './launch.js';
import type { Probe } from './probe.js';
import { readProvision } from './provision.js';

export interface Workspace {
  /** Absolute path of the workspace VS Code has open. */
  root: string;
  /** Absolute path of a workspace-relative file. */
  file(relative: string): string;
  /** Write a file inside the workspace. After the test the original comes back, or a new file is removed. */
  write(relative: string, content: string): void;
  read(relative: string): string;
}

/** Fixture files whose content in the open workspace no longer matches the committed copy. */
const changedFixtureFiles = (workspaceDir: string): string[] =>
  (fs.readdirSync(FIXTURE_ROOT, { recursive: true, withFileTypes: true }) as fs.Dirent[])
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(FIXTURE_ROOT, path.join(entry.parentPath, entry.name)))
    .filter((relative) => {
      const current = path.join(workspaceDir, relative);
      return (
        !fs.existsSync(current) ||
        fs.readFileSync(current, 'utf8') !==
          fs.readFileSync(path.join(FIXTURE_ROOT, relative), 'utf8')
      );
    });

/**
 * Errors that fail a test: a crash, anything from the webview's origins
 * (`vscode-webview://`, the webview resource origin), and any error with no url
 * (code run in the page, console or uncaught). The workbench always runs from
 * `vscode-file://`, so its console noise is ignored.
 */
export const isWebviewError = ({ kind, url }: RawError): boolean =>
  kind === 'crash' ||
  url === '' ||
  url.startsWith('vscode-webview://') ||
  url.includes('vscode-resource');

export const test = base.extend<
  {
    app: ElectronApplication;
    page: Page;
    probe: Probe;
    workspace: Workspace;
    gate: ErrorGate;
    allowedErrors: RegExp[];
    expectedErrors: RegExp[];
  },
  { session: Session }
>({
  allowedErrors: [[], { option: true }],
  expectedErrors: [[], { option: true }],
  session: [
    async ({}, use) => {
      const session = await launchVSCode(readProvision());
      await use(session);
      await session.dispose();
    },
    // Above the sum of the waits inside (launch 120s, workbench 90s, probe 60s, activation 120s,
    // close 15s), so a slow start fails with its own error, not a fixture timeout.
    { scope: 'worker', timeout: 450_000 },
  ],
  app: async ({ session }, use) => {
    await use(session.app);
  },
  page: async ({ session }, use) => {
    await use(session.page);
  },
  probe: async ({ session }, use) => {
    await use(session.probe);
  },
  workspace: async ({ session }, use) => {
    const root = session.workspaceDir;
    // Original content per absolute path; null means the test created the file.
    const originals = new Map<string, string | null>();
    const file = (relative: string): string => path.join(root, relative);
    // Reads may probe anywhere; writes never leave the workspace copy.
    const inside = (relative: string): string => {
      const resolved = path.resolve(root, relative);
      if (!resolved.startsWith(root + path.sep)) {
        throw new Error(`refusing to write ${resolved}: outside ${root}`);
      }
      return resolved;
    };
    try {
      await use({
        root,
        file,
        read: (relative) => fs.readFileSync(file(relative), 'utf8'),
        write: (relative, content) => {
          const target = inside(relative);
          if (!originals.has(target)) {
            originals.set(target, fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null);
          }
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, content);
        },
      });
    } finally {
      originals.forEach((content, target) => {
        if (content === null) {
          fs.rmSync(target, { force: true });
        } else {
          fs.writeFileSync(target, content);
        }
      });
    }
  },
  // Auto: runs for every test, so no test has to remember to clean up.
  gate: [
    async ({ session, allowedErrors, expectedErrors }, use, testInfo) => {
      const gate = createErrorGate({ accept: isWebviewError });
      const unwatch = gate.watch(session.page);
      const context = session.app.context();
      await context.tracing.start({ screenshots: true, snapshots: true, sources: false });
      await use(gate);
      unwatch();
      const failed = testInfo.status !== testInfo.expectedStatus;
      if (failed) {
        const tracePath = testInfo.outputPath('trace.zip');
        await context.tracing.stop({ path: tracePath });
        await testInfo.attach('trace', { path: tracePath, contentType: 'application/zip' });
        await testInfo.attach('window', {
          body: await session.page.screenshot(),
          contentType: 'image/png',
        });
      } else {
        await context.tracing.stop();
      }
      await session.probe.reset();
      if (!failed) {
        // A test that leaves a fixture changed would poison the next one.
        expect(changedFixtureFiles(session.workspaceDir), 'fixture files left changed').toEqual([]);
        gate.verify({ allowed: allowedErrors, expected: expectedErrors });
      }
    },
    { auto: true },
  ],
});

export { expect };
