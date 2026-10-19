/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — which raw errors the
 * VS Code lane's gate keeps. No VS Code imports, so `__tests__/` can run it without a window.
 */
import type { RawError } from '../../shared/error-gate.js';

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

/**
 * VS Code's own webview shell (`webview/browser/pre/index.html`, served as
 * `vscode-webview://<id>/index.html`) throws this when a frame or its service worker
 * is briefly gone while frames swap. It is VS Code's race, not ours. Exact text, and
 * only from the shell: the plugin runs in `fake.html` or the resource origin, so the
 * same text from there still fails.
 */
export const isVSCodeShellNoise = ({ kind, text, url }: RawError): boolean =>
  kind === 'pageerror' &&
  text === 'Found unexpected null' &&
  /^vscode-webview:\/\/[^/]+\/index\.html(?:[?#:]|$)/.test(url);

/** The VS Code lane's `accept`: webview errors, minus the shell's own race. */
export const acceptWebviewError = (error: RawError): boolean =>
  isWebviewError(error) && !isVSCodeShellNoise(error);
