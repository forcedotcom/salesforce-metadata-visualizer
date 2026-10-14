/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — each plugin renders in VS Code.
 *
 * Loops over the shared `PLUGIN_CASES`, so a plugin added there is covered in
 * both lanes. A plugin error boundary still draws something, so each case checks
 * for the label the view draws from the fixture, not just that a tab opened.
 * The gate fails the test on any webview error.
 */
import { PLUGIN_CASES } from '../../fixtures/plugin-cases.js';
import { drawn } from '../../fixtures/selectors.js';
import { expect, test } from '../helpers/vscode-test.js';
import { clickTitleButton, openFile, waitForVisualizer } from '../helpers/workbench.js';

for (const { id, file, text } of PLUGIN_CASES) {
  test(`${id} renders its fixture`, async ({ page, probe, workspace }) => {
    await openFile(page, probe, workspace.file(file));
    await clickTitleButton(page);
    const frame = await waitForVisualizer(page);
    await expect(drawn(frame, text)).toBeVisible();
  });
}
