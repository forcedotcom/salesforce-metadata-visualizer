/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — activation.
 *
 * Both extensions come up on `sfdx-project.json`, the Visualize button shows
 * only for files a plugin handles, and the registry knows every plugin the
 * shared cases name.
 */
import { PLUGIN_CASES } from '../../shared/plugin-cases.js';
import { VISUALIZER_EXTENSION_ID } from '../helpers/launch.js';
import { CORE_EXTENSION_ID } from '../helpers/provision.js';
import { expect, test } from '../helpers/vscode-test.js';
import { openFile, titleButton } from '../helpers/workbench.js';

test('the visualizer and the core extension are active in the fixture workspace', async ({
  probe,
}) => {
  const state = await probe.snapshot([VISUALIZER_EXTENSION_ID, CORE_EXTENSION_ID]);
  expect(state.extensions).toEqual({
    [VISUALIZER_EXTENSION_ID]: { installed: true, active: true },
    [CORE_EXTENSION_ID]: { installed: true, active: true },
  });
});

test.describe('the registry knows each plugin', () => {
  for (const { id, file } of PLUGIN_CASES) {
    test(`${id}: getVisualizerInfo maps its fixture to the plugin id`, async ({
      probe,
      workspace,
    }) => {
      const info = await probe.execute<{ pluginId: string } | null>(
        'sf.metadata.viz.getVisualizerInfo',
        [workspace.file(file)]
      );
      expect(info?.pluginId).toBe(id);
    });
  }
});

test('getVisualizerInfo is null for a file no plugin handles', async ({ probe, workspace }) => {
  const info = await probe.execute('sf.metadata.viz.getVisualizerInfo', [
    workspace.file('sfdx-project.json'),
  ]);
  expect(info).toBeNull();
});

test('the Visualize button shows for a visualizable file and not for others', async ({
  page,
  probe,
  workspace,
}) => {
  await openFile(page, probe, workspace.file(PLUGIN_CASES[0].file));
  await expect(titleButton(page)).toBeVisible();
  await openFile(page, probe, workspace.file('sfdx-project.json'));
  await expect(titleButton(page)).toHaveCount(0);
});

test('List Plugins shows every plugin that loaded, in a dialog', async ({ page, probe }) => {
  await probe.execute('sf.metadata.viz.listPlugins');

  const dialog = page.locator('.monaco-dialog-box');
  await expect(dialog).toBeVisible();
  const text = await dialog.innerText();
  const count = Number(/Loaded Plugins \((\d+)\)/.exec(text)?.[1]);
  expect(count).toBeGreaterThanOrEqual(PLUGIN_CASES.length);
  expect(text.match(/Author:/g)).toHaveLength(count);

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});
