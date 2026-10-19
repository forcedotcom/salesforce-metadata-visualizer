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
 *   workspace — the fixture workspace copy. Files a test writes are restored (or removed, if new) after it,
 *               once the reset has closed the view.
 *   gate      — auto: every test is reset after it (editors, the modal editor, notifications, settings), then
 *               checked to be back at the baseline (no tabs, no dialog, baseline theme), and
 *               a passing test fails on a webview page error or console error, or on a fixture file it left changed, unless
 *               `allowedErrors` matches it. `expectedErrors` must each be caught.
 *               The workbench has its own noise; only errors from the webview count.
 *               Tracing runs until the last check; any failure, body or teardown, attaches the
 *               trace and a shot of the window taken before the reset (see diagnostics.ts).
 */
/* eslint-disable no-empty-pattern */
import fs from 'node:fs';
import path from 'node:path';
import { test as base, expect, type ElectronApplication, type Page } from '@playwright/test';
import { FIXTURE_ROOT } from '../../shared/plugin-cases.js';
import { createErrorGate, type ErrorGate } from '../../shared/error-gate.js';
import { withDiagnostics } from './diagnostics.js';
import { BASELINE_THEME_KIND, launchVSCode, type Session } from './launch.js';
import type { Probe } from './probe.js';
import { readProvision } from './provision.js';
import { acceptWebviewError } from './webview-errors.js';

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

/** The workspace a test sees, and the undo the gate runs once VS Code has let go of the files. */
interface WorkspaceFiles {
  workspace: Workspace;
  /** Put back every file the test wrote, and remove the ones it created. Safe to call twice. */
  restore(): void;
}

const createWorkspaceFiles = (root: string): WorkspaceFiles => {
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
  return {
    workspace: {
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
    },
    restore: () => {
      originals.forEach((content, target) => {
        if (content === null) {
          fs.rmSync(target, { force: true });
        } else {
          fs.writeFileSync(target, content);
        }
      });
      originals.clear();
    },
  };
};

/**
 * Fail unless VS Code is back where every test starts: one empty editor group,
 * no unsaved document, no dialog, no quick input, the baseline theme. Polled, because closing and theme changes
 * settle after the commands return. A leak fails the test that caused it.
 */
const expectBaseline = async (session: Session): Promise<void> => {
  await expect
    .poll(
      async () => {
        const state = await session.probe.snapshot();
        return {
          tabs: state.tabs.map((t) => t.label),
          groups: state.groups,
          dirty: state.dirty,
          themeKind: state.themeKind,
        };
      },
      { message: 'VS Code is not back to its baseline after the test' }
    )
    .toEqual({ tabs: [], groups: 1, dirty: [], themeKind: BASELINE_THEME_KIND });
  await expect(session.page.getByRole('dialog'), 'a dialog is still open').toHaveCount(0);
  await expect(
    session.page.locator('.quick-input-widget'),
    'quick input is still open'
  ).toBeHidden();
};

export const test = base.extend<
  {
    app: ElectronApplication;
    page: Page;
    probe: Probe;
    workspace: Workspace;
    files: WorkspaceFiles;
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
  // The gate restores the files after the reset; this teardown only catches a gate that threw first.
  files: async ({ session }, use) => {
    const files = createWorkspaceFiles(session.workspaceDir);
    try {
      await use(files);
    } finally {
      files.restore();
    }
  },
  workspace: async ({ files }, use) => {
    await use(files.workspace);
  },
  // Auto: runs for every test, so no test has to remember to clean up.
  gate: [
    async ({ session, files, allowedErrors, expectedErrors }, use, testInfo) => {
      const gate = createErrorGate({ accept: acceptWebviewError });
      await withDiagnostics(
        { tracing: session.app.context().tracing, screenshot: () => session.page.screenshot() },
        testInfo,
        async () => {
          // Watch only once the body runs: if tracing fails to start, no listener is left on the page.
          const unwatch = gate.watch(session.page);
          try {
            await use(gate);
          } finally {
            // Errors the reset raises (closing the view) are not the test's.
            unwatch();
          }
        },
        async (bodyFailed) => {
          // No keys here: a key sent at teardown lands in whatever has focus, an editor included.
          // Close the view before files change back, so it never reloads mid-teardown.
          await session.probe.reset();
          files.restore();
          await expectBaseline(session);
          if (!bodyFailed) {
            // A test that leaves a fixture changed would poison the next one.
            expect(changedFixtureFiles(session.workspaceDir), 'fixture files left changed').toEqual(
              []
            );
            gate.verify({ allowed: allowedErrors, expected: expectedErrors });
          }
        }
      );
    },
    { auto: true },
  ],
});

export { expect };
