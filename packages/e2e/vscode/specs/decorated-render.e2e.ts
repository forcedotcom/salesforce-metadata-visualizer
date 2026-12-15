/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — a File render with a Decoration.
 *
 * Another extension opens a metadata file with a Decoration (host data laid over
 * the render, such as a debug path) through `sf.metadata.viz.showVisualizerData`
 * with a `filePath`: `data` is then the Decoration. The caller must be an
 * installed extension, the Decoration plain data and `pluginId` the plugin that
 * renders the file, or nothing renders. A Decoration lasts until the next render,
 * and `sf.metadata.viz.updateVisualizerData` cannot change it. The probe runs the
 * command in the extension host, as a caller extension would. Args reach it as
 * JSON, so the hostile Decorations here are ones JSON can carry: an own
 * `__proto__` key, and nesting too deep.
 */
import { pluginCase } from '../../shared/plugin-cases.js';
import { drawn, flowDecorationBlock } from '../../shared/selectors.js';
import { CORE_EXTENSION_ID } from '../helpers/provision.js';
import type { Probe } from '../helpers/probe.js';
import { expect, test } from '../helpers/vscode-test.js';
import { openFile, tab, VISUALIZATION_TAB, visualizerFrame } from '../helpers/workbench.js';

const SHOW = 'sf.metadata.viz.showVisualizerData';
const FLOW = pluginCase('flow');
const SCHEMA = pluginCase('schema');
const EDITED_LABEL = `${FLOW.text} Edited`;

type Shown = { ok: true; renderId: string; updateToken: string } | { ok: false; code: string };

const DECORATION = {
  decoratedElements: [{ elementApiName: 'Route_By_Priority', decorationType: 'executed' }],
};

// In an object literal `__proto__` sets the prototype. JSON.parse makes it an own
// key, and it stays one through the probe's JSON round trip.
const OWN_PROTO_KEY: unknown = JSON.parse('{ "__proto__": { "polluted": true } }');

/** Deeper than the 64 levels the command allows. */
const tooDeep = (): unknown => {
  let value: unknown = 'leaf';
  for (let i = 0; i < 100; i++) {
    value = { child: value };
  }
  return value;
};

const decorated = (filePath: string, overrides: Record<string, unknown> = {}) => ({
  callerId: CORE_EXTENSION_ID,
  pluginId: FLOW.id,
  filePath,
  data: DECORATION,
  ...overrides,
});

const show = (probe: Probe, arg: unknown) => probe.execute<Shown>(SHOW, [arg]);

const editLabel = (original: string) =>
  original.replace(`<label>${FLOW.text}</label>`, `<label>${EDITED_LABEL}</label>`);

test('a Decoration on a flow draws the flow and reports decoration_unsupported', async ({
  page,
  probe,
  workspace,
}) => {
  // Published plugins have no parseDecoration yet. Becomes the first commented case once they do.
  expect(await show(probe, decorated(workspace.file(FLOW.file)))).toEqual({
    ok: false,
    code: 'decoration_unsupported',
  });
  const frame = visualizerFrame(page);
  await expect(drawn(frame, FLOW.text)).toBeVisible();
  await expect(flowDecorationBlock(frame)).toHaveCount(0);
});

test.describe('refused before any render', () => {
  const cases: Array<[string, string, Record<string, unknown>, string]> = [
    [
      'a Decoration with an own __proto__ key',
      FLOW.file,
      { data: OWN_PROTO_KEY },
      'unsafe_payload',
    ],
    ['a Decoration nested too deep', FLOW.file, { data: tooDeep() }, 'unsafe_payload'],
    [
      'a caller that is not installed',
      FLOW.file,
      { callerId: 'nobody.not-installed' },
      'caller_not_installed',
    ],
    ['a file no plugin renders', 'sfdx-project.json', {}, 'file_not_supported'],
    [
      'a plugin that does not render the file',
      FLOW.file,
      { pluginId: SCHEMA.id },
      'file_not_supported',
    ],
    // Never plugin_not_payload_capable: callers read that code as "visualizer too old".
    ['a payload-only plugin', FLOW.file, { pluginId: 'flowintent' }, 'file_not_supported'],
  ];
  for (const [name, file, overrides, code] of cases) {
    test(`for ${name}`, async ({ page, probe, workspace }) => {
      expect(await show(probe, decorated(workspace.file(file), overrides))).toEqual({
        ok: false,
        code,
      });
      await expect(tab(page, VISUALIZATION_TAB)).toHaveCount(0);
    });
  }
});

test('a flow with unsaved changes reports unsaved_changes and shows the unsaved screen', async ({
  page,
  probe,
  workspace,
}) => {
  const file = workspace.file(FLOW.file);
  await openFile(page, probe, file);
  await probe.edit(file, editLabel(workspace.read(FLOW.file)));

  expect(await show(probe, decorated(file))).toEqual({ ok: false, code: 'unsaved_changes' });
  await expect(
    visualizerFrame(page).locator('body').getByText('Unsaved changes detected')
  ).toBeVisible();
});

// TODO(decorated-render): needs @salesforce/metadata-plugins with parseDecoration.
// test('a Decoration on a flow shows inside the flow view', async ({ page, probe, workspace }) => {
//   const shown = await show(probe, decorated(workspace.file(FLOW.file)));
//   expect(shown).toEqual({
//     ok: true,
//     renderId: expect.any(String),
//     updateToken: expect.any(String),
//   });
//   const frame = visualizerFrame(page);
//   await expect(drawn(frame, FLOW.text)).toBeVisible();
//   const block = flowDecorationBlock(frame);
//   await expect(block).toBeVisible();
//   expect(JSON.parse(await block.innerText())).toEqual(DECORATION);
//
//   const { renderId, updateToken } = shown as { renderId: string; updateToken: string };
//   expect(
//     await probe.execute('sf.metadata.viz.updateVisualizerData', [
//       { renderId, updateToken, data: DECORATION },
//     ])
//   ).toEqual({ ok: false, code: 'update_unsupported' });
// });

// TODO(decorated-render): needs @salesforce/metadata-plugins with parseDecoration.
// test('saving the flow again draws it without the Decoration', async ({
//   page,
//   probe,
//   workspace,
// }) => {
//   // Saving redraws the view only with autoLoadVisualization on (see live-update.e2e.ts).
//   await probe.setConfig('salesforce.metadataVisualizer', 'autoLoadVisualization', true);
//   const file = workspace.file(FLOW.file);
//   await openFile(page, probe, file);
//   // Let the auto-load render land first, so it cannot supersede the decorated one.
//   await expect(drawn(visualizerFrame(page), FLOW.text)).toBeVisible();
//   expect(await show(probe, decorated(file))).toEqual({
//     ok: true,
//     renderId: expect.any(String),
//     updateToken: expect.any(String),
//   });
//   await expect(flowDecorationBlock(visualizerFrame(page))).toBeVisible();
//
//   await probe.edit(file, editLabel(workspace.read(FLOW.file)), true);
//
//   const frame = visualizerFrame(page);
//   await expect(drawn(frame, EDITED_LABEL)).toBeVisible();
//   await expect(flowDecorationBlock(frame)).toHaveCount(0);
// });

// TODO(decorated-render): needs @salesforce/metadata-plugins with parseDecoration.
// test.describe('Retry after an error in the flow view', () => {
//   test.use({ expectedErrors: [/^pageerror: .*thrown in the flow view/] });
//
//   test('draws the flow without the Decoration', async ({ page, probe, workspace }) => {
//     expect(await show(probe, decorated(workspace.file(FLOW.file)))).toEqual({
//       ok: true,
//       renderId: expect.any(String),
//       updateToken: expect.any(String),
//     });
//     const frame = visualizerFrame(page);
//     await expect(flowDecorationBlock(frame)).toBeVisible();
//     await frame.locator('#root').evaluate(() => {
//       setTimeout(() => {
//         throw new Error('thrown in the flow view');
//       }, 0);
//     });
//     await frame.locator('body').getByRole('button', { name: 'Retry' }).click();
//
//     await expect(drawn(frame, FLOW.text)).toBeVisible();
//     await expect(flowDecorationBlock(frame)).toHaveCount(0);
//   });
// });
