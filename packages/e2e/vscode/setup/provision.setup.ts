/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — the "vscode-setup" project.
 *
 * Runs before the `vscode` project: downloads VS Code and installs the core
 * extension (and the VSIX, when `E2E_VSIX` is set). Cached under `.vscode-test/`,
 * so a warm run only checks that the files are there.
 */
import { test } from '@playwright/test';
import { provisionVSCode } from '../helpers/provision.js';

test('provision VS Code and the core extension', async () => {
  test.setTimeout(900_000);
  const provision = await provisionVSCode();
  console.log(
    `[vscode-e2e] VS Code ${provision.version}, core ${provision.coreVersion}, ${provision.vsix ? `VSIX ${provision.vsix}` : 'extension from source'}`
  );
});
