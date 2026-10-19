/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — the view follows the VS Code theme.
 *
 * A theme change reloads the webview. The view comes back in the new theme,
 * in the same single tab, with the real `--vscode-*` values of that theme.
 */
import { FILES, SCHEMA } from '../../shared/plugin-cases.js';
import { drawn } from '../../shared/selectors.js';
import { expect, test } from '../helpers/vscode-test.js';
import {
  clickTitleButton,
  openFile,
  tab,
  VISUALIZATION_TAB,
  visualizerFrame,
  waitForVisualizer,
} from '../helpers/workbench.js';

const DARK = 2;
const LIGHT = 1;

const readTheme = (page: Parameters<typeof visualizerFrame>[0]) =>
  visualizerFrame(page)
    .locator('body')
    .evaluate(() => ({
      bodyClass: document.body.className,
      background: getComputedStyle(document.body)
        .getPropertyValue('--vscode-editor-background')
        .trim(),
    }));

test('switching the color theme reloads the view in the new theme', async ({
  page,
  probe,
  workspace,
}) => {
  await openFile(page, probe, workspace.file(FILES.schemaA));
  await clickTitleButton(page);
  await waitForVisualizer(page);
  const dark = await readTheme(page);
  expect(dark.bodyClass).toContain('vscode-dark');
  expect((await probe.snapshot()).themeKind).toBe(DARK);

  await probe.setConfig('workbench', 'colorTheme', 'Default Light Modern');

  await expect.poll(async () => (await probe.snapshot()).themeKind).toBe(LIGHT);
  // The view reloads after the theme changes, so read it once the reload is done
  // (polled: a read while the frame swaps throws or sees the old page).
  await expect(drawn(visualizerFrame(page), SCHEMA.text)).toBeVisible();
  await expect
    .poll(() => readTheme(page))
    .toEqual({
      bodyClass: expect.stringContaining('vscode-light'),
      background: expect.stringMatching(/^#[0-9a-f]{6}/i),
    });
  expect((await readTheme(page)).background).not.toBe(dark.background);
  await expect(drawn(visualizerFrame(page), SCHEMA.text)).toBeVisible();
  await expect(tab(page, VISUALIZATION_TAB)).toHaveCount(1);
});

test('the view starts in the theme that is already active', async ({ page, probe, workspace }) => {
  await probe.setConfig('workbench', 'colorTheme', 'Default Light Modern');
  await expect.poll(async () => (await probe.snapshot()).themeKind).toBe(LIGHT);
  await openFile(page, probe, workspace.file(FILES.schemaA));
  await clickTitleButton(page);
  await waitForVisualizer(page);
  await expect(visualizerFrame(page).locator('body')).toHaveClass(/vscode-light/);
});
