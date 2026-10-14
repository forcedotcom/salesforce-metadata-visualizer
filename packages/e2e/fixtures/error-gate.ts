/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — the "no silent errors" gate both lanes share.
 *
 * A plugin error boundary still renders something, so a visible view is no
 * proof of a good render. The gate collects every uncaught page error, console
 * error, crash and PLUGIN_ERROR a test's pages raise. When the test passed,
 * `verify` fails it on any error that `allowed` or `expected` does not match,
 * and on any `expected` error that never came.
 *
 * Entries are strings: "pageerror: …", "console: …", "crash", "PLUGIN_ERROR: {json}".
 * The lanes differ only in where errors come from: the web lane also gets
 * PLUGIN_ERROR through a context binding; VS Code filters host noise with `ignore`.
 */
import { expect, type Page } from '@playwright/test';

export interface ErrorGateOptions {
  /** Drop an error before it counts (e.g. VS Code workbench noise that isn't the webview). */
  ignore?: (entry: string) => boolean;
}

export interface ErrorGate {
  /** Everything caught so far, in order. */
  readonly errors: string[];
  /** Record one entry (e.g. a PLUGIN_ERROR from a binding). */
  record(entry: string): void;
  /** Watch a page for page errors, console errors and crashes. */
  watch(page: Page): void;
  /** Fail on an uncaught error, or an expected one that never came. Call it only after a pass. */
  verify(rules: { allowed?: RegExp[]; expected?: RegExp[] }): void;
}

export const createErrorGate = (options: ErrorGateOptions = {}): ErrorGate => {
  const errors: string[] = [];
  const record = (entry: string): void => {
    if (!options.ignore?.(entry)) {
      errors.push(entry);
    }
  };
  return {
    errors,
    record,
    watch: (page) => {
      page.on('pageerror', (e) => record(`pageerror: ${e.message}`));
      page.on('crash', () => record('crash'));
      page.on('console', (m) => {
        if (m.type() === 'error') {
          record(`console: ${m.text()}`);
        }
      });
    },
    verify: ({ allowed = [], expected = [] }) => {
      const missing = expected.filter((re) => !errors.some((e) => re.test(e)));
      expect(missing.map(String), 'expected errors not caught').toEqual([]);
      const ok = [...allowed, ...expected];
      expect(errors.filter((e) => !ok.some((re) => re.test(e)))).toEqual([]);
    },
  };
};
