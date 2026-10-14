/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — the view follows the file.
 *
 * The view reads the file on disk. An unsaved edit replaces it with a "save your file" notice.
 * With `autoLoadVisualization` on, saving redraws the view and switching files switches it, no click.
 * Edits go through the probe as editor edits, the same event a keystroke raises.
 */
import { FILES, PLUGIN_CASES } from '../../fixtures/plugin-cases.js';
import { drawn } from '../../fixtures/selectors.js';
import type { FrameLocator } from '@playwright/test';
import { expect, test } from '../helpers/vscode-test.js';
import {
  clickTitleButton,
  openFile,
  tab,
  VISUALIZATION_TAB,
  visualizerFrame,
  waitForVisualizer,
} from '../helpers/workbench.js';

/** The schema card's "Label: <text>" line (the prefix is a separate span). */
const masterLabel = (frame: FrameLocator, label: string) =>
  frame
    .locator('.object-card__subtitle[title="Master Label"]')
    .filter({ hasText: new RegExp(`^Label: ${label}$`) });

const AUTOLOAD = ['salesforce.metadataVisualizer', 'autoLoadVisualization'] as const;

/** The notice the view shows while its file has unsaved changes. */
const unsavedNotice = (frame: FrameLocator) =>
  frame.locator('body').getByText('Unsaved changes detected');

const labelEdit = (original: string) =>
  original.replace('<label>Schema Test A</label>', '<label>Schema Test A Edited</label>');

test('an unsaved edit replaces the view with a save-your-file notice', async ({
  page,
  probe,
  workspace,
}) => {
  const file = workspace.file(FILES.schemaA);
  const original = workspace.read(FILES.schemaA);
  await openFile(page, probe, file);
  await clickTitleButton(page);
  await expect(masterLabel(await waitForVisualizer(page), 'Schema Test B')).toBeVisible();

  await probe.edit(file, labelEdit(original));

  const frame = visualizerFrame(page);
  await expect(unsavedNotice(frame)).toBeVisible();
  await expect(frame.locator('body').getByText('Save your file to get the latest')).toBeVisible();
  // The view never shows text that is not on disk.
  expect(workspace.read(FILES.schemaA)).toBe(original);
});

test.describe('with autoLoadVisualization on', () => {
  test.beforeEach(async ({ probe }) => {
    await probe.setConfig(AUTOLOAD[0], AUTOLOAD[1], true);
  });

  test('saving the edit redraws the view with the new text', async ({ page, probe, workspace }) => {
    const file = workspace.file(FILES.schemaA);
    const edited = labelEdit(workspace.read(FILES.schemaA));
    await openFile(page, probe, file);
    await expect(masterLabel(await waitForVisualizer(page), 'Schema Test B')).toBeVisible();

    await probe.edit(file, edited);
    await expect(unsavedNotice(visualizerFrame(page))).toBeVisible();

    await probe.edit(file, edited, true);

    await expect(masterLabel(visualizerFrame(page), 'Schema Test A Edited')).toBeVisible();
    await expect(unsavedNotice(visualizerFrame(page))).toHaveCount(0);
    expect(workspace.read(FILES.schemaA)).toBe(edited);
  });

  test('opening a visualizable file opens the view without a click', async ({
    page,
    probe,
    workspace,
  }) => {
    await expect(tab(page, VISUALIZATION_TAB)).toHaveCount(0);
    await openFile(page, probe, workspace.file(PLUGIN_CASES[0].file));
    const frame = await waitForVisualizer(page);
    await expect(drawn(frame, 'SchemaTestA__c')).toBeVisible();
  });

  test("switching to another plugin's file switches the view", async ({
    page,
    probe,
    workspace,
  }) => {
    const [schema, flow] = [PLUGIN_CASES[0], PLUGIN_CASES[1]];
    await openFile(page, probe, workspace.file(schema.file));
    await expect(drawn(await waitForVisualizer(page), schema.text)).toBeVisible();

    await openFile(page, probe, workspace.file(flow.file));
    await expect(drawn(visualizerFrame(page), flow.text)).toBeVisible();
    await expect(tab(page, VISUALIZATION_TAB)).toHaveCount(1);
  });
});
