/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — where the VS Code lane keeps its files.
 *
 * Everything the lane writes lives under `packages/e2e/.vscode-test/` (git-ignored):
 * the VS Code download, the extensions dirs and the provision record.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** `packages/e2e`. */
export const E2E_ROOT = path.resolve(HERE, '../..');

/** The extension under test, built by `npm run build:core-sdk && npm run build:framework && npm run build:visualizer`. */
export const EXTENSION_PATH = path.resolve(E2E_ROOT, '../visualizer-vscode-ext');

/** The probe extension (a test-only helper, see `probe-ext/`). */
export const PROBE_EXTENSION_PATH = path.resolve(E2E_ROOT, 'vscode/probe-ext');

/** Git-ignored cache and scratch dir of the lane. */
export const CACHE_DIR = path.join(E2E_ROOT, '.vscode-test');

/** What the setup project learned, read by the worker fixture. */
export const PROVISION_FILE = path.join(CACHE_DIR, 'provision.json');
