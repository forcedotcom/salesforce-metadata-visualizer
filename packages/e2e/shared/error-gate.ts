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
 * PLUGIN_ERROR through a context binding; VS Code filters workbench noise with `accept`.
 */
import { expect, type ConsoleMessage, type Page } from '@playwright/test';

/** One raw error as a page reported it, before it becomes an entry. */
export interface RawError {
  kind: 'pageerror' | 'console' | 'crash';
  text: string;
  /** Source url, when the page gave one (console messages do; page errors don't). */
  url: string;
}

export interface ErrorGateOptions {
  /** Return false to drop a raw error (e.g. VS Code workbench noise that isn't the webview). */
  accept?: (error: RawError) => boolean;
}

export interface ErrorGate {
  /** Everything caught so far, in order. */
  readonly errors: string[];
  /** Record one entry (e.g. a PLUGIN_ERROR from a binding). */
  record(entry: string): void;
  /** Watch a page for page errors, console errors and crashes. Returns a function that stops watching. */
  watch(page: Page): () => void;
  /** Fail on an uncaught error, or an expected one that never came. Call it only after a pass. */
  verify(rules: { allowed?: RegExp[]; expected?: RegExp[] }): void;
}

export const createErrorGate = (options: ErrorGateOptions = {}): ErrorGate => {
  const errors: string[] = [];
  const record = (entry: string): void => {
    errors.push(entry);
  };
  const report = (error: RawError): void => {
    if (options.accept?.(error) ?? true) {
      record(error.kind === 'crash' ? 'crash' : `${error.kind}: ${error.text}`);
    }
  };
  return {
    errors,
    record,
    watch: (page) => {
      // A page error carries no url of its own; the first frame in its stack says where it came from.
      // Skip the "Name: message" header first: a url inside the message is not where it ran.
      const onPageError = (e: Error): void => {
        const stack = e.stack ?? '';
        const header = `${e.name}: ${e.message}`;
        const frames = stack.startsWith(header) ? stack.slice(header.length) : stack;
        report({
          kind: 'pageerror',
          text: e.message,
          url: /[a-z-]+:\/\/[^\s)]+/.exec(frames)?.[0] ?? '',
        });
      };
      const onCrash = (): void => report({ kind: 'crash', text: '', url: '' });
      const onConsole = (m: ConsoleMessage): void => {
        if (m.type() === 'error') {
          report({ kind: 'console', text: m.text(), url: m.location().url });
        }
      };
      page.on('pageerror', onPageError);
      page.on('crash', onCrash);
      page.on('console', onConsole);
      return () => {
        page.off('pageerror', onPageError);
        page.off('crash', onCrash);
        page.off('console', onConsole);
      };
    },
    verify: ({ allowed = [], expected = [] }) => {
      const missing = expected.filter((re) => !errors.some((e) => re.test(e)));
      expect(missing.map(String), 'expected errors not caught').toEqual([]);
      const ok = [...allowed, ...expected];
      expect(errors.filter((e) => !ok.some((re) => re.test(e)))).toEqual([]);
    },
  };
};
