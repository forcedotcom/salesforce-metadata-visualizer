/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — when a file cannot be drawn.
 *
 * A broken file shows the extension's error view (not a blank tab and not an
 * uncaught error), Retry re-reads the file, and the gear opens the settings.
 * The last test proves the gate itself: an error raised inside the webview is caught.
 */
import { FILES, PLUGIN_CASES } from '../../fixtures/plugin-cases.js';
import { drawn } from '../../fixtures/selectors.js';
import { expect, test } from '../helpers/vscode-test.js';
import {
  clickTitleButton,
  openFile,
  tab,
  VISUALIZATION_TAB,
  visualizerFrame,
  waitForVisualizer,
} from '../helpers/workbench.js';

const MALFORMED_NAME = 'Malformed.flexipage-meta.xml';

const openBroken = async (
  page: Parameters<typeof openFile>[0],
  probe: Parameters<typeof openFile>[1],
  absolutePath: string
) => {
  await openFile(page, probe, absolutePath);
  await clickTitleButton(page);
  await tab(page, VISUALIZATION_TAB).first().waitFor();
  return visualizerFrame(page).locator('.viz-wrapper');
};

test('a malformed file shows the parsing error view', async ({ page, probe, workspace }) => {
  const view = await openBroken(page, probe, workspace.file(FILES.malformedFlexipage));
  await expect(view.getByText('Parsing Error')).toBeVisible();
  await expect(view.getByText('Invalid FlexiPage XML: missing required elements')).toBeVisible();
  await expect(view.locator('.viz-filename')).toHaveText(MALFORMED_NAME);
  await expect(view.getByRole('button', { name: 'Retry' })).toBeVisible();
});

test('Retry draws the view once the file is fixed', async ({ page, probe, workspace }) => {
  const flexipage = PLUGIN_CASES.find((c) => c.id === 'flexipage');
  if (!flexipage) {
    throw new Error('flexipage case missing');
  }
  const view = await openBroken(page, probe, workspace.file(FILES.malformedFlexipage));
  await expect(view.getByText('Parsing Error')).toBeVisible();

  workspace.write(FILES.malformedFlexipage, workspace.read(flexipage.file));
  await view.getByRole('button', { name: 'Retry' }).click();

  await expect(drawn(visualizerFrame(page), flexipage.text)).toBeVisible();
});

test('the settings gear opens the visualizer settings', async ({ page, probe, workspace }) => {
  const view = await openBroken(page, probe, workspace.file(FILES.malformedFlexipage));
  await view.locator('.viz-settings-btn').click();
  // Recent VS Code opens the Settings editor as a modal dialog, not as a tab.
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings).toBeVisible();
  await expect(
    settings.getByText('@ext:salesforce.salesforcedx-metadata-visualizer-vscode')
  ).toBeVisible();
});

test.describe('an error raised inside the view', () => {
  test.use({ expectedErrors: [/^pageerror: .*thrown in the plugin/] });

  test('shows the Runtime Error view, and the gate sees it', async ({ page, probe, workspace }) => {
    await openFile(page, probe, workspace.file(FILES.schemaA));
    await clickTitleButton(page);
    const frame = await waitForVisualizer(page);
    await frame.locator('#root').evaluate(() => {
      setTimeout(() => {
        throw new Error('thrown in the plugin');
      }, 0);
    });
    // The gate verifies the page error (as expected) when the test ends.
    const view = visualizerFrame(page).locator('body');
    await expect(view.getByText('Runtime Error')).toBeVisible();
    await expect(view.getByText('Uncaught Error: thrown in the plugin')).toBeVisible();
    await expect(view.getByRole('button', { name: 'Retry' })).toBeVisible();
  });
});

test.describe('the error gate', () => {
  test.use({ expectedErrors: [/^console: boom from the plugin$/] });

  test('catches a console error written inside the view', async ({ page, probe, workspace }) => {
    await openFile(page, probe, workspace.file(FILES.schemaA));
    await clickTitleButton(page);
    const frame = await waitForVisualizer(page);
    await frame.locator('#root').evaluate(() => {
      console.error('boom from the plugin');
    });
    await expect(drawn(frame, 'SchemaTestA__c')).toBeVisible();
  });
});
