/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — the in-memory payload API.
 *
 * Another extension pushes a typed payload with the hidden commands
 * `sf.metadata.viz.showVisualizerData` and `sf.metadata.viz.updateVisualizerData`
 * (no file on disk). The caller must be an installed extension; the plugin
 * (`flowintent`, payload-only) is allowed by the `advanced.payloadPlugins` setting.
 * The probe runs the commands in the extension host, as a caller extension would.
 */
import { drawn } from '../../shared/selectors.js';
import { CORE_EXTENSION_ID } from '../helpers/provision.js';
import type { Probe } from '../helpers/probe.js';
import { expect, test } from '../helpers/vscode-test.js';
import { tab, VISUALIZATION_TAB, visualizerFrame } from '../helpers/workbench.js';

const SHOW = 'sf.metadata.viz.showVisualizerData';
const UPDATE = 'sf.metadata.viz.updateVisualizerData';
const PLUGIN = 'flowintent';

type Shown = { ok: true; renderId: string; updateToken: string } | { ok: false; code: string };
type Updated = { ok: true; renderId: string; revision: number } | { ok: false; code: string };

const intentFlow = (flowLabel: string) => ({
  flowLabel,
  nodes: [
    { id: 'start', label: 'Start here', type: 'start' },
    { id: 'end', label: 'Finish here', type: 'end' },
  ],
  edges: [{ from: 'start', to: 'end' }],
});

// JSON turns `[undefined]` into `[null]`, so "no arguments" must send an empty list.
const show = (probe: Probe, arg: unknown) =>
  probe.execute<Shown>(SHOW, arg === undefined ? [] : [arg]);
const update = (probe: Probe, arg: unknown) => probe.execute<Updated>(UPDATE, [arg]);

const shownOk = async (probe: Probe, label: string) => {
  const result = await show(probe, {
    callerId: CORE_EXTENSION_ID,
    pluginId: PLUGIN,
    data: intentFlow(label),
  });
  if (!result.ok) {
    throw new Error(`show failed: ${result.code}`);
  }
  return result;
};

test('show draws the payload in the Visualization tab', async ({ page, probe }) => {
  const result = await shownOk(probe, 'Order intake');
  expect(result.renderId).toMatch(/^[\w-]{8,}$/);
  expect(result.updateToken.length).toBeGreaterThan(16);
  await expect(tab(page, VISUALIZATION_TAB)).toHaveCount(1);
  await expect(drawn(visualizerFrame(page), 'Order intake')).toBeVisible();
});

test('the update token never reaches the webview', async ({ page, probe }) => {
  const { updateToken } = await shownOk(probe, 'Order intake');
  const frame = visualizerFrame(page);
  await expect(drawn(frame, 'Order intake')).toBeVisible();
  const leaked = await frame
    .locator('html')
    .evaluate((html, token) => html.outerHTML.includes(token), updateToken);
  expect(leaked).toBe(false);
});

test('update with the token redraws the same render, revision by revision', async ({
  page,
  probe,
}) => {
  const { renderId, updateToken } = await shownOk(probe, 'Order intake');
  const first = await update(probe, { renderId, updateToken, data: intentFlow('Order v2') });
  expect(first).toEqual({ ok: true, renderId, revision: 1 });
  await expect(drawn(visualizerFrame(page), 'Order v2')).toBeVisible();

  const second = await update(probe, { renderId, updateToken, data: intentFlow('Order v3') });
  expect(second).toEqual({ ok: true, renderId, revision: 2 });
  await expect(drawn(visualizerFrame(page), 'Order v3')).toBeVisible();
  await expect(tab(page, VISUALIZATION_TAB)).toHaveCount(1);
});

test('update is refused with a wrong token', async ({ probe }) => {
  const { renderId } = await shownOk(probe, 'Order intake');
  const result = await update(probe, {
    renderId,
    updateToken: 'not-the-token',
    data: intentFlow('Hijacked'),
  });
  expect(result).toEqual({ ok: false, code: 'unauthorized' });
});

test('update is refused for a render that is not current', async ({ probe }) => {
  const first = await shownOk(probe, 'First');
  await shownOk(probe, 'Second');
  const result = await update(probe, {
    renderId: first.renderId,
    updateToken: first.updateToken,
    data: intentFlow('Late'),
  });
  expect(result).toEqual({ ok: false, code: 'stale_render' });
});

test.describe('show is refused', () => {
  const valid = { callerId: CORE_EXTENSION_ID, pluginId: PLUGIN, data: intentFlow('x') };
  const cases: Array<[string, unknown, string]> = [
    ['no arguments', undefined, 'invalid_arguments'],
    ['no data', { ...valid, data: undefined }, 'invalid_arguments'],
    [
      'a caller that is not installed',
      { ...valid, callerId: 'nobody.not-installed' },
      'caller_not_installed',
    ],
    ['a plugin that does not exist', { ...valid, pluginId: 'no-such-plugin' }, 'plugin_not_found'],
    [
      'a file plugin that takes no payload',
      { ...valid, pluginId: 'schema' },
      'plugin_not_payload_capable',
    ],
  ];
  for (const [name, arg, code] of cases) {
    test(`for ${name}`, async ({ page, probe }) => {
      expect(await show(probe, arg)).toEqual({ ok: false, code });
      await expect(tab(page, VISUALIZATION_TAB)).toHaveCount(0);
    });
  }
});
