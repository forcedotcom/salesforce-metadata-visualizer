/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — the assembled-bundle round-trip spec.
 *
 * Loads the engine's real `visualizeMetadata()` HTML bundle in a real iframe
 * (via the node:http harness + parent relay). Only what needs the real engine:
 *   - getPlugin resolves each file plugin and its engine-built bundle
 *     boots in a frame: the injected bridge exists, data arrives, and a
 *     label from the fixture is drawn;
 *   - every browser test fails on a page error, console error or PLUGIN_ERROR
 *     (the `context` fixture in helpers/engine-test; self-tested below);
 *   - the bundle is self-contained: once the network settles, the frame has
 *     made no request beyond its own document (only the parent fetches /data);
 *   - the engine's own getUpdatedParsedMetadata() message, posted as-is,
 *     re-renders the loaded bundle with the new source;
 *   - an update from a sibling frame or the bundle itself is dropped; the same
 *     message from the parent lands;
 *   - embedded via srcdoc with an opaque origin, the bundle still boots, gets
 *     data and fetches nothing, and still takes the engine's update;
 *   - the test host itself answers only the bundle frame (not a sibling) and
 *     replies to the right targetOrigin per embed mode;
 *   - with the engine's selectableNodes, vibe-edit mounts in the bundle and a
 *     selection + prompt reaches the parent as SUBMIT_EDIT through the bridge
 *     (click or Cmd/Ctrl+Enter), no prompt or plain Enter sends nothing,
 *     N selected → N attachments;
 *   - the inlined platform CSS resolves the right theme tokens (default, light);
 *   - the real parser reads the project through the host IFileSystem, and a
 *     malformed file comes back as a structured Parsing error (no browser).
 *
 * Input checks and result shapes are Jest unit tests in the web adapter.
 * Failure paths and edits on disk: engine-errors.e2e.ts and live-edit.e2e.ts.
 *
 * The source guard is tested here on the engine's assembled bundle (forged
 * sibling and self posts). Per-plugin DOM, the guard's core-sdk unit cases and
 * the mock-host transport cases live in the plugins repo's web e2e suite.
 * Don't duplicate those here.
 */
import type { FrameLocator, Page } from '@playwright/test';
import path from 'node:path';
import { ErrorCategory } from '@salesforce/metadata-core-sdk';
import type { WebVisualizationEngine } from '@salesforce/metadata-visualizer-web';
import { parsedResponse, FIXTURE_ROOT } from '../helpers/engine-harness.js';
import { test, expect, type Serve } from '../helpers/engine-test.js';

const D = 'force-app/main/default';

/** One entry per file-based plugin: its id, fixture file, and a label the view draws from it. */
const PLUGIN_CASES = [
  {
    id: 'schema',
    file: `${D}/objects/SchemaTestA__c/SchemaTestA__c.object-meta.xml`,
    text: 'SchemaTestA__c',
  },
  { id: 'flow', file: `${D}/flows/Route_Support_Case.flow-meta.xml`, text: 'Route Support Case' },
  { id: 'agent', file: `${D}/aiAgents/Support_Bot.agent`, text: 'Support Bot' },
  {
    id: 'permissionset',
    file: `${D}/permissionsets/Sales_Manager.permissionset-meta.xml`,
    text: 'Grants for the sales manager role',
  },
  {
    id: 'flexipage',
    file: `${D}/flexipages/Account_Record_Page.flexipage-meta.xml`,
    text: 'Account Record Page',
  },
] as const;

const SCHEMA_A = path.join(FIXTURE_ROOT, PLUGIN_CASES[0].file);
// Not linked to A, so A's view doesn't draw it: an update to C visibly changes the data.
const SCHEMA_C = path.join(
  FIXTURE_ROOT,
  `${D}/objects/SchemaTestC__c/SchemaTestC__c.object-meta.xml`
);

/** An element under #root whose whole text is `text`: drawn by the view, not part of a longer message. */
const drawn = (frame: FrameLocator, text: string) =>
  frame.locator('#root').getByText(text, { exact: true }).first();

/**
 * Self-contained: the bundle frame fetched nothing but its own document, and
 * only the parent fetched /data. Waits for the first 500 ms network-idle window,
 * so a fetch fired soon after first paint is caught. A timer-driven fetch after
 * the page has gone idle is not.
 */
const expectSelfContained = async (page: Page, seen: Fetch[]) => {
  await page.waitForLoadState('networkidle');
  expect(seen.map((r) => r.path)).toContain('/bundle'); // the tracker sees the bundle request
  const bundleFetches = seen.filter((r) => !r.fromParent);
  const parentFetches = seen.filter((r) => r.fromParent);
  // srcdoc: the parent fetches /bundle, and the frame fetches nothing.
  expect(bundleFetches.map((r) => r.path).filter((p) => p !== '/bundle')).toEqual([]);
  expect(
    parentFetches
      .map((r) => r.path)
      .filter((p) => !['/', '/bundle', '/data', '/favicon.ico'].includes(p))
  ).toEqual([]);
};

/** The bundle's frame: `/bundle` by URL, `about:srcdoc` when inlined. */
const bundleFrame = (page: Page, url = '/bundle') => {
  const frame = page.frames().find((f) => f.url().includes(url));
  if (!frame) {
    throw new Error(`bundle frame not found (url ~ "${url}")`);
  }
  return frame;
};

type Fetch = { path: string; fromParent: boolean };

/**
 * Every http(s) request the page makes: `pathname` (or the full URL if
 * off-origin), and whether the parent page made it. A navigation request
 * belongs to the frame it loads into, so `/bundle` by URL counts as the frame's.
 */
const requests = (page: Page, origin: string): Fetch[] => {
  const seen: Fetch[] = [];
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (url.protocol.startsWith('http')) {
      seen.push({
        path: url.origin === origin ? url.pathname : r.url(),
        fromParent: r.frame() === page.mainFrame(),
      });
    }
  });
  return seen;
};

test.describe('engine bundle boots each plugin', () => {
  for (const c of PLUGIN_CASES) {
    test(`${c.id}: getPlugin → bundle → data → render`, async ({ page, engine, serve }) => {
      const file = path.join(FIXTURE_ROOT, c.file);

      // The engine owns file→plugin resolution.
      expect(engine.getPlugin(file)?.id).toBe(c.id);

      const { bundle, error } = await engine.visualizeMetadata(c.id);
      expect(error).toBeNull();

      const harness = await serve({
        bundleHtml: bundle!.body,
        data: await parsedResponse(engine, file),
      });
      const seen = requests(page, new URL(harness.url).origin);
      await page.goto(harness.url);
      const frame = page.frameLocator('#plugin');
      // Data arrived and was drawn: a label from the fixture shows. Anything
      // beyond that is the plugins repo's job.
      await expect(drawn(frame, c.text)).toBeVisible({ timeout: 10000 });
      // The engine-injected bridge is live in the frame.
      expect(
        await bundleFrame(page).evaluate(
          () =>
            typeof (window as { __ExtensionHostPostMessage?: unknown }).__ExtensionHostPostMessage
        )
      ).toBe('function');
      await expectSelfContained(page, seen);
    });
  }
});

/** Load the schema bundle with A's data, wait until A is drawn. */
const openSchemaA = async (page: Page, engine: WebVisualizationEngine, serve: Serve) => {
  const { bundle } = await engine.visualizeMetadata('schema');
  const harness = await serve({
    bundleHtml: bundle!.body,
    data: await parsedResponse(engine, SCHEMA_A),
  });
  await page.goto(harness.url);
  const frame = page.frameLocator('#plugin');
  await expect(drawn(frame, 'SchemaTestA__c')).toBeVisible({ timeout: 10000 });
  await expect(drawn(frame, 'SchemaTestC__c')).toHaveCount(0);
  return frame;
};

test('engine update message re-renders the loaded bundle', async ({ page, engine, serve }) => {
  const frame = await openSchemaA(page, engine, serve);

  // Post the engine's message verbatim, for a different, unlinked file.
  const { error, pluginDataUpdateMessage } = await engine.getUpdatedParsedMetadata(SCHEMA_C);
  expect(error).toBeNull();
  expect(pluginDataUpdateMessage?.payload.context).toMatchObject({ filePath: SCHEMA_C });
  await page.evaluate((m) => window.__mvPost(m), pluginDataUpdateMessage as unknown);

  // The new data was drawn: C's object is on screen and A's is gone.
  await expect(drawn(frame, 'SchemaTestC__c')).toBeVisible({ timeout: 5000 });
  await expect(drawn(frame, 'SchemaTestA__c')).toHaveCount(0);
});

test('an update not from the parent window is dropped', async ({ page, engine, serve }) => {
  const frame = await openSchemaA(page, engine, serve);
  const { error, pluginDataUpdateMessage: update } =
    await engine.getUpdatedParsedMetadata(SCHEMA_C);
  expect(error).toBeNull();
  const bundle = bundleFrame(page);
  // Proof the forgeries arrive: the bundle logs each update it receives, and who sent it.
  await bundle.evaluate(() => {
    const got: string[] = [];
    (window as { __got?: string[] }).__got = got;
    window.addEventListener('message', (e) => {
      if (e.data?.type === 'PLUGIN_DATA_UPDATE') {
        got.push(e.source === window.parent ? 'parent' : e.source === window ? 'self' : 'other');
      }
    });
  });
  const received = () => bundle.evaluate(() => (window as { __got?: string[] }).__got);

  // Forged 1: a sibling frame (same origin) posts the update to the bundle.
  await page.evaluate(async (m) => {
    const sibling = document.createElement('iframe');
    sibling.srcdoc = `<script>onmessage = (e) =>
      parent.document.getElementById('plugin').contentWindow.postMessage(e.data, '*');</script>`;
    await new Promise((loaded) => {
      sibling.onload = loaded;
      document.body.append(sibling);
    });
    sibling.contentWindow!.postMessage(m, '*');
  }, update as unknown);
  // One at a time, so the log order is fixed.
  await expect.poll(received).toEqual(['other']);
  // Forged 2: the bundle posts the update to itself.
  await bundle.evaluate((m) => window.postMessage(m, '*'), update as unknown);

  // Both reached the bundle, from the forged sources...
  await expect.poll(received).toEqual(['other', 'self']);
  // ...and neither was drawn (a render would follow within a frame or two).
  await page.waitForTimeout(500);
  await expect(drawn(frame, 'SchemaTestA__c')).toBeVisible();
  await expect(drawn(frame, 'SchemaTestC__c')).toHaveCount(0);

  // The same message from the parent does land, so it was the source that was rejected.
  await page.evaluate((m) => window.__mvPost(m), update as unknown);
  await expect.poll(received).toEqual(['other', 'self', 'parent']);
  await expect(drawn(frame, 'SchemaTestC__c')).toBeVisible({ timeout: 5000 });
});

test('srcdoc embed with an opaque origin boots and gets data', async ({ page, engine, serve }) => {
  const { bundle } = await engine.visualizeMetadata('schema');
  const harness = await serve({
    bundleHtml: bundle!.body,
    data: await parsedResponse(engine, SCHEMA_A),
  });
  const seen = requests(page, new URL(harness.url).origin);
  await page.goto(`${harness.url}?embed=srcdoc`);
  // Data arrived over postMessage and was drawn.
  await expect(drawn(page.frameLocator('#plugin'), 'SchemaTestA__c')).toBeVisible({
    timeout: 10000,
  });
  // Inlined, so the parent fetches the HTML; the bundle itself fetches nothing.
  await expectSelfContained(page, seen);
  // The bundle really ran with an opaque origin, not the harness's.
  expect(await bundleFrame(page, 'about:srcdoc').evaluate(() => window.origin)).toBe('null');
});

test('engine update message re-renders a srcdoc-embedded bundle', async ({
  page,
  engine,
  serve,
}) => {
  const { bundle } = await engine.visualizeMetadata('schema');
  const harness = await serve({
    bundleHtml: bundle!.body,
    data: await parsedResponse(engine, SCHEMA_A),
  });
  await page.goto(`${harness.url}?embed=srcdoc`);
  const frame = page.frameLocator('#plugin');
  await expect(drawn(frame, 'SchemaTestA__c')).toBeVisible({ timeout: 10000 });

  // The opaque-origin bundle still accepts the parent's update, posted with '*'.
  const { error, pluginDataUpdateMessage } = await engine.getUpdatedParsedMetadata(SCHEMA_C);
  expect(error).toBeNull();
  await page.evaluate((m) => window.__mvPost(m), pluginDataUpdateMessage as unknown);
  await expect(drawn(frame, 'SchemaTestC__c')).toBeVisible({ timeout: 5000 });
  await expect(drawn(frame, 'SchemaTestA__c')).toHaveCount(0);
});

// Checks the test host (helpers/parent.html) itself: it must behave like a real
// host, or the tests above prove less than they claim.
test.describe('the test host behaves like a real host', () => {
  const replies = (page: Page) =>
    page.evaluate(() => window.__mvSent.filter((m) => m.type === 'PLUGIN_DATA_RESPONSE').length);
  const requestsSeen = (page: Page) =>
    page.evaluate(() => window.__mvInbox.filter((m) => m.type === 'REQUEST_PLUGIN_DATA').length);

  test('it answers only the bundle frame, not a sibling', async ({ page, engine, serve }) => {
    await openSchemaA(page, engine, serve);
    // The bundle's own boot request was answered once.
    expect(await replies(page)).toBe(1);
    expect(await requestsSeen(page)).toBe(1);

    // A sibling frame (same origin) asks the parent for data.
    await page.evaluate(async () => {
      const sibling = document.createElement('iframe');
      sibling.srcdoc = `<script>parent.postMessage({ type: 'REQUEST_PLUGIN_DATA' }, '*');</script>`;
      await new Promise((loaded) => {
        sibling.onload = loaded;
        document.body.append(sibling);
      });
    });
    // The bundle asks again afterwards. The parent handles messages in order, so
    // once this reply is out the sibling's request has been handled too.
    await bundleFrame(page).evaluate(() =>
      window.parent.postMessage({ type: 'REQUEST_PLUGIN_DATA' }, '*')
    );
    await expect.poll(() => replies(page)).toBe(2);
    await page.waitForTimeout(300); // a late reply to the sibling would show here
    expect(await replies(page)).toBe(2);
    // The sibling's request was not even recorded as coming from the bundle.
    expect(await requestsSeen(page)).toBe(2);
  });

  const EMBEDS = [
    { name: 'URL embed', query: '', targetOrigin: (origin: string) => origin },
    { name: 'srcdoc embed', query: '?embed=srcdoc', targetOrigin: () => '*' },
  ];
  for (const e of EMBEDS) {
    test(`${e.name}: replies use the expected targetOrigin`, async ({ page, engine, serve }) => {
      const { bundle } = await engine.visualizeMetadata('schema');
      const harness = await serve({
        bundleHtml: bundle!.body,
        data: await parsedResponse(engine, SCHEMA_A),
      });
      await page.goto(`${harness.url}${e.query}`);
      await expect(drawn(page.frameLocator('#plugin'), 'SchemaTestA__c')).toBeVisible({
        timeout: 10000,
      });
      // The URL embed names the page's own origin; only an opaque srcdoc origin needs '*'.
      const sent = await page.evaluate(() => window.__mvSent);
      expect(sent).toEqual([
        { type: 'PLUGIN_DATA_RESPONSE', targetOrigin: e.targetOrigin(new URL(harness.url).origin) },
      ]);
    });
  }
});

test.describe('vibe-edit posts SUBMIT_EDIT to the parent', () => {
  type Node = { id: string; apiName: string };

  /** Boot the schema bundle with the engine's selectableNodes and turn select mode on. */
  async function openSelectMode(page: Page, engine: WebVisualizationEngine, serve: Serve) {
    const { bundle } = await engine.visualizeMetadata('schema');
    const data = await parsedResponse(engine, SCHEMA_A);
    const nodes = data.selectableNodes as Node[];
    const harness = await serve({ bundleHtml: bundle!.body, data });
    await page.goto(harness.url);
    const frame = page.frameLocator('#plugin');
    await expect(drawn(frame, 'SchemaTestA__c')).toBeVisible({ timeout: 10000 });
    // By role + accessible name, not CSS class: the vibe-edit UI ships in the plugins bundle.
    const enterSelectMode = () =>
      frame.getByRole('button', { name: 'Select components to edit with AI' }).click();
    await enterSelectMode();
    const panel = frame.getByRole('dialog', { name: 'Edit selected metadata with AI' });

    // The marquee overlay covers the canvas and hit-tests by point, so click
    // the node's spot with the raw mouse instead of the element itself.
    const select = async (apiName: string, additive = false) => {
      const node = nodes.find((n) => n.apiName === apiName)!;
      const target = frame.locator(`[data-mv-id="${node.id}"]`);
      // A raw click off-screen hits nothing; fail here, not at the selection count.
      await expect(target).toBeInViewport();
      // Wait until the node stops moving (layout / fit-view), then click where it is.
      let box = (await target.boundingBox())!;
      await expect
        .poll(async () => {
          const prev = box;
          box = (await target.boundingBox())!;
          return box.x === prev.x && box.y === prev.y;
        })
        .toBe(true);
      if (additive) {
        await page.keyboard.down('Shift');
      }
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      if (additive) {
        await page.keyboard.up('Shift');
      }
    };
    return {
      panel,
      input: panel.getByRole('textbox'),
      submit: panel.getByRole('button', { name: 'Send to Agent' }),
      select,
      enterSelectMode,
    };
  }

  // parent.html records only posts whose event.source is the bundle frame.
  const submits = (page: Page) =>
    page.evaluate(() => window.__mvInbox.filter((m) => m.type === 'SUBMIT_EDIT'));

  test('selection + prompt → SUBMIT_EDIT, by click and by Cmd/Ctrl+Enter', async ({
    page,
    engine,
    serve,
  }) => {
    const { panel, input, submit, select, enterSelectMode } = await openSelectMode(
      page,
      engine,
      serve
    );
    await select('Status__c');
    await expect(panel).toContainText('Edit Element (1 Selected)');

    // No prompt, or only spaces, keeps submit off and sends nothing.
    await expect(submit).toBeDisabled();
    await input.fill('   ');
    await expect(submit).toBeDisabled();
    // Plain Enter is a newline, not a send.
    await input.fill('Make it required');
    await input.press('Enter');
    expect(await submits(page)).toEqual([]);

    await input.fill('  Make it required  ');
    await expect(submit).toBeEnabled();
    await submit.click();

    await expect
      .poll(() => submits(page))
      .toEqual([
        {
          type: 'SUBMIT_EDIT',
          payload: {
            prompt: 'Make it required',
            attachments: [
              expect.objectContaining({
                elementType: 'field',
                apiName: 'Status__c',
                parent: 'SchemaTestA__c',
                fileName: 'SchemaTestA__c.object-meta.xml',
              }),
            ],
          },
        },
      ]);

    // A send closes select mode. Reopen it and send with the shortcut.
    await enterSelectMode();
    await select('RelatedB__c');
    await input.fill('Add help text');
    await input.press('ControlOrMeta+Enter');
    await expect.poll(() => submits(page)).toHaveLength(2);
    const [, { payload }] = await submits(page);
    expect(payload).toEqual({
      prompt: 'Add help text',
      attachments: [expect.objectContaining({ apiName: 'RelatedB__c' })],
    });
  });

  test('N selected → N attachments', async ({ page, engine, serve }) => {
    const { panel, input, submit, select } = await openSelectMode(page, engine, serve);
    await select('Status__c');
    await select('RelatedB__c', true);
    await expect(panel).toContainText('Edit Element (2 Selected)');
    await input.fill('Add help text');
    await submit.click();

    await expect.poll(() => submits(page)).toHaveLength(1);
    const [{ payload }] = await submits(page);
    const names = (payload as { attachments: { apiName: string }[] }).attachments
      .map((a) => a.apiName)
      .sort();
    expect(names).toEqual(['RelatedB__c', 'Status__c']);
  });
});

test.describe('inlined platform CSS resolves theme tokens', () => {
  const THEMES = [
    { theme: undefined, canvas: '#1e1e1e' },
    { theme: 'light', canvas: '#ffffff' },
  ] as const;
  for (const t of THEMES) {
    test(`${t.theme ?? 'default'} theme`, async ({ page, engine, serve }) => {
      const { bundle, error } = await engine.visualizeMetadata('schema', { theme: t.theme });
      expect(error).toBeNull();
      const harness = await serve({
        bundleHtml: bundle!.body,
        data: await parsedResponse(engine, SCHEMA_A),
      });
      await page.goto(harness.url);
      await expect(drawn(page.frameLocator('#plugin'), 'SchemaTestA__c')).toBeVisible({
        timeout: 10000,
      });
      const canvas = await bundleFrame(page).evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--mv-canvas-bg').trim()
      );
      expect(canvas).toBe(t.canvas);
    });
  }
});

// Self-tests for the error check in helpers/engine-test. Each raises one error
// and lists it in expectedErrors: the fixture fails the test if that error is
// not caught, or if anything else is (e.g. a broken binding throwing in
// parent.html). So these go red only for the reason they target.
test.describe('the error check catches', () => {
  const open = async (page: Page, engine: WebVisualizationEngine, serve: Serve) => {
    await openSchemaA(page, engine, serve);
    return bundleFrame(page);
  };
  const ERRORS = [
    {
      name: 'a PLUGIN_ERROR',
      caught: [/^PLUGIN_ERROR: .*"message":"boom"/],
      raise: () => parent.postMessage({ type: 'PLUGIN_ERROR', payload: { message: 'boom' } }, '*'),
    },
    { name: 'a console error', caught: [/^console: boom$/], raise: () => console.error('boom') },
    {
      name: 'an uncaught page error, and the bundle reports it',
      // The bundle's global handler also posts it to the host as a PLUGIN_ERROR.
      caught: [/^pageerror: boom$/, /^PLUGIN_ERROR: .*"message":"Uncaught Error: boom"/],
      raise: () =>
        setTimeout(() => {
          throw new Error('boom');
        }),
    },
  ];
  for (const e of ERRORS) {
    test.describe(() => {
      // Tuple form: a bare [RegExp, RegExp] would read as [value, fixture options].
      test.use({ expectedErrors: [e.caught, { scope: 'test' }] });
      test(e.name, async ({ page, engine, serve }) => {
        const bundle = await open(page, engine, serve);
        await bundle.evaluate(e.raise);
        await page.waitForTimeout(200); // let the event reach the fixture
      });
    });
  }

  test.describe('but lets allowedErrors through', () => {
    test.use({ allowedErrors: [/^console: boom$/] });
    test('(allowed console error passes)', async ({ page, engine, serve }) => {
      const bundle = await open(page, engine, serve);
      await bundle.evaluate(() => console.error('boom'));
      await page.waitForTimeout(200);
    });
  });
});

test.describe('real parse through the host IFileSystem', () => {
  test('schema parse reads sibling objects', async ({ engine }) => {
    const outcome = await engine.getParsedMetadata(SCHEMA_A);
    // Description__c exists only under SchemaTestB__c/fields: the parser had to
    // scan the project through the host's IFileSystem to find it.
    expect(JSON.stringify(outcome.result?.data)).toContain('Description__c');
  });

  test('malformed file → structured Parsing error, never throws', async ({ engine }) => {
    const outcome = await engine.getParsedMetadata(
      path.join(FIXTURE_ROOT, `${D}/flexipages/Malformed.flexipage-meta.xml`)
    );
    expect(outcome.result).toBeNull();
    expect(outcome.error?.category).toBe(ErrorCategory.Parsing);
  });
});
