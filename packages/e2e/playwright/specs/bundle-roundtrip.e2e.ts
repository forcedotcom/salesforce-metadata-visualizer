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
 *     boots in a frame: the injected bridge exists, data arrives, the root
 *     renders, no "Not running inside a frame";
 *   - the bundle is self-contained: the frame makes no request beyond its
 *     own document (the parent fetches /data);
 *   - the engine's own getUpdatedParsedMetadata() message, posted as-is,
 *     re-renders the loaded bundle with the new source;
 *   - embedded via srcdoc with an opaque origin, the bundle still boots and gets data;
 *   - with the engine's selectableNodes, vibe-edit mounts in the bundle and a
 *     selection + prompt reaches the parent as SUBMIT_EDIT through the bridge
 *     (click or Cmd/Ctrl+Enter), no prompt or plain Enter sends nothing,
 *     N selected → N attachments;
 *   - the inlined platform CSS resolves the right theme tokens (default, light);
 *   - the real parser reads the project through the host IFileSystem, and a
 *     malformed file comes back as a structured Parsing error (no browser).
 *
 * Input checks and result shapes are Jest unit tests in the web adapter.
 *
 * Per-plugin DOM, the core-sdk trust guard and the mock-host transport cases
 * live in the plugins repo's web e2e suite. Don't duplicate them here.
 */
import type { Page } from '@playwright/test';
import path from 'node:path';
import { ErrorCategory } from '@salesforce/metadata-core-sdk';
import type { WebVisualizationEngine } from '@salesforce/metadata-visualizer-web';
import { parsedResponse, FIXTURE_ROOT } from '../helpers/engine-harness.js';
import { test, expect, type Serve } from '../helpers/engine-test.js';

const D = 'force-app/main/default';

/** One entry per file-based plugin: its id + fixture file. */
const PLUGIN_CASES = [
  {
    id: 'schema',
    file: `${D}/objects/SchemaTestA__c/SchemaTestA__c.object-meta.xml`,
  },
  { id: 'flow', file: `${D}/flows/Route_Support_Case.flow-meta.xml` },
  { id: 'agent', file: `${D}/aiAgents/Support_Bot.agent` },
  {
    id: 'permissionset',
    file: `${D}/permissionsets/Sales_Manager.permissionset-meta.xml`,
  },
  {
    id: 'flexipage',
    file: `${D}/flexipages/Account_Record_Page.flexipage-meta.xml`,
  },
] as const;

const SCHEMA_A = path.join(FIXTURE_ROOT, PLUGIN_CASES[0].file);
const SCHEMA_B = path.join(
  FIXTURE_ROOT,
  `${D}/objects/SchemaTestB__c/SchemaTestB__c.object-meta.xml`
);

const consoleErrors = (page: Page): string[] => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text());
    }
  });
  return errors;
};

/** The bundle's frame: `/bundle` by URL, `about:srcdoc` when inlined. */
const bundleFrame = (page: Page, url = '/bundle') => {
  const frame = page.frames().find((f) => f.url().includes(url));
  if (!frame) {
    throw new Error(`bundle frame not found (url ~ "${url}")`);
  }
  return frame;
};

/** Every http(s) request the page makes, as `pathname` (or the full URL if off-origin). */
const requests = (page: Page, origin: string): string[] => {
  const seen: string[] = [];
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (url.protocol.startsWith('http')) {
      seen.push(url.origin === origin ? url.pathname : r.url());
    }
  });
  return seen;
};

test.describe('engine bundle boots each plugin', () => {
  for (const c of PLUGIN_CASES) {
    test(`${c.id}: getPlugin → bundle → data → render`, async ({ page, engine, serve }) => {
      const errors = consoleErrors(page);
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
      // Data arrived and the plugin mounted. What it draws is the plugins repo's job.
      await expect(frame.locator('#root > *').first()).toBeVisible({ timeout: 10000 });
      await expect(frame.locator('.error-message')).toHaveCount(0);
      // The engine-injected bridge is live in the frame.
      expect(
        await bundleFrame(page).evaluate(
          () =>
            typeof (window as { __ExtensionHostPostMessage?: unknown }).__ExtensionHostPostMessage
        )
      ).toBe('function');
      expect(errors.join('\n')).not.toContain('Not running inside a frame');
      // Self-contained: no script, style or asset fetch beyond the documents + data.
      expect(seen).toContain('/bundle'); // the tracker sees frame requests
      expect(seen.filter((p) => !['/', '/bundle', '/data', '/favicon.ico'].includes(p))).toEqual(
        []
      );
    });
  }
});

test('engine update message re-renders the loaded bundle', async ({ page, engine, serve }) => {
  const { bundle } = await engine.visualizeMetadata('schema');
  const harness = await serve({
    bundleHtml: bundle!.body,
    data: await parsedResponse(engine, SCHEMA_A),
  });
  await page.goto(harness.url);
  const root = page.frameLocator('#plugin').locator('#root');
  // The view names the source file from payload.context: wait for A's.
  await expect(root).toContainText('SchemaTestA__c.object-meta.xml', { timeout: 10000 });

  // Post the engine's message verbatim, for a different file.
  const { error, pluginDataUpdateMessage } = await engine.getUpdatedParsedMetadata(SCHEMA_B);
  expect(error).toBeNull();
  expect(pluginDataUpdateMessage?.payload.context).toMatchObject({ filePath: SCHEMA_B });
  await page.evaluate((m) => window.__mvPost(m), pluginDataUpdateMessage as unknown);

  // The update landed: the view now shows B's source, not A's.
  await expect(root).toContainText('SchemaTestB__c.object-meta.xml', { timeout: 5000 });
  await expect(root).not.toContainText('SchemaTestA__c.object-meta.xml');
  await expect(page.frameLocator('#plugin').locator('.error-message')).toHaveCount(0);
});

test('srcdoc embed with an opaque origin boots and gets data', async ({ page, engine, serve }) => {
  const { bundle } = await engine.visualizeMetadata('schema');
  const harness = await serve({
    bundleHtml: bundle!.body,
    data: await parsedResponse(engine, SCHEMA_A),
  });
  await page.goto(`${harness.url}?embed=srcdoc`);
  const root = page.frameLocator('#plugin').locator('#root');
  // Data arrived over postMessage: the view names the source file.
  await expect(root).toContainText('SchemaTestA__c.object-meta.xml', { timeout: 10000 });
  await expect(page.frameLocator('#plugin').locator('.error-message')).toHaveCount(0);
  // The bundle really ran with an opaque origin, not the harness's.
  expect(await bundleFrame(page, 'about:srcdoc').evaluate(() => window.origin)).toBe('null');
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
      const box = (await target.boundingBox())!;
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
      await expect(page.frameLocator('#plugin').locator('#root > *').first()).toBeVisible({
        timeout: 10000,
      });
      const canvas = await bundleFrame(page).evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--mv-canvas-bg').trim()
      );
      expect(canvas).toBe(t.canvas);
    });
  }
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
