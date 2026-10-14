/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — every way into the visualizer.
 *
 * Each test opens a file, uses one real entry point (no command shortcut), and
 * expects the Visualization tab and a view drawn from the file. Ported from the
 * old ExTester suite (command palette, editor title button), plus both context menus.
 */
import { FILES } from '../../fixtures/plugin-cases.js';
import { drawn } from '../../fixtures/selectors.js';
import { expect, test } from '../helpers/vscode-test.js';
import {
  clickTitleButton,
  openFile,
  tab,
  VISUALIZATION_TAB,
  visualizeFromEditorContextMenu,
  visualizeFromExplorerContextMenu,
  visualizeFromPalette,
  visualizerFrame,
  waitForVisualizer,
} from '../helpers/workbench.js';

const FILE = FILES.schemaA;
const NAME = 'SchemaTestA__c.object-meta.xml';

test.describe('open the visualizer from', () => {
  test.beforeEach(async ({ page, probe, workspace }) => {
    await openFile(page, probe, workspace.file(FILE));
    await expect(tab(page, VISUALIZATION_TAB)).toHaveCount(0);
  });

  test('the command palette', async ({ page }) => {
    await visualizeFromPalette(page);
    const frame = await waitForVisualizer(page);
    await expect(drawn(frame, 'SchemaTestA__c')).toBeVisible();
  });

  test('the editor title button', async ({ page }) => {
    await clickTitleButton(page);
    const frame = await waitForVisualizer(page);
    await expect(drawn(frame, 'SchemaTestA__c')).toBeVisible();
  });

  test('the editor context menu', async ({ app, page }) => {
    await visualizeFromEditorContextMenu(page, app);
    const frame = await waitForVisualizer(page);
    await expect(drawn(frame, 'SchemaTestA__c')).toBeVisible();
  });

  test('the explorer context menu', async ({ app, page, probe }) => {
    await visualizeFromExplorerContextMenu(page, app, probe, NAME);
    const frame = await waitForVisualizer(page);
    await expect(drawn(frame, 'SchemaTestA__c')).toBeVisible();
  });
});

test('a second visualize reuses the one Visualization tab', async ({ page, probe, workspace }) => {
  await openFile(page, probe, workspace.file(FILE));
  await clickTitleButton(page);
  await waitForVisualizer(page);
  await openFile(page, probe, workspace.file(FILES.schemaC));
  await clickTitleButton(page);
  // Wait for the second file to draw, so the count is checked after the view had its chance to open a tab.
  await expect(drawn(visualizerFrame(page), 'SchemaTestC__c')).toBeVisible();
  await expect(tab(page, VISUALIZATION_TAB)).toHaveCount(1);
});
