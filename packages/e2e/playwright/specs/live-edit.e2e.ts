/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — editing a file on disk, end to end.
 *
 * The full seam, in a real browser: a temp copy of the fixture workspace, a real
 * engine over a real file system, the engine's bundle in the parent page. A test
 * edits a file on disk, calls getUpdatedParsedMetadata, posts the engine's
 * message to the bundle as PLUGIN_DATA_UPDATE (what a host's file watcher would
 * do; the engine has no watcher of its own), and checks what the UI draws:
 *   - an edit that adds a node, then one that removes it again;
 *   - an edit that breaks the file: the engine reports the error and has no
 *     message to send; the fix then re-renders;
 *   - a delete, then a re-create.
 *
 * What the UI does on a failed update is not tested: a host that gets an error
 * has nothing to post, and the contract does not say what it should send
 * instead. The initial envelope comes from the engine too (not the harness), so
 * its fileId follows the engine's counter.
 *
 * Schema carries the add/remove edit. The break and delete cases use the
 * flexipage: the schema plugin scans the folder, so it tolerates both.
 */
import { readFile } from 'node:fs/promises';
import type { FrameLocator, Page } from '@playwright/test';
import { ErrorCategory } from '@salesforce/metadata-core-sdk';
import { test, expect, type Serve, type Workspace } from '../helpers/engine-test.js';

const SCHEMA_A = 'objects/SchemaTestA__c/SchemaTestA__c.object-meta.xml';
const RELATES_C = 'objects/SchemaTestA__c/fields/RelatesC__c.field-meta.xml';
// A lookup from A to C: C is not linked to A until this file exists.
const RELATES_C_XML = `<?xml version="1.0" encoding="UTF-8"?>
<CustomField xmlns="http://soap.sforce.com/2006/04/metadata">
    <fullName>RelatesC__c</fullName>
    <label>Relates C</label>
    <referenceTo>SchemaTestC__c</referenceTo>
    <relationshipLabel>Cs</relationshipLabel>
    <relationshipName>Cs</relationshipName>
    <type>Lookup</type>
</CustomField>`;

const PAGE = 'flexipages/Account_Record_Page.flexipage-meta.xml';
const MALFORMED = 'flexipages/Malformed.flexipage-meta.xml';

const drawn = (frame: FrameLocator, text: string) =>
  frame.locator('#root').getByText(text, { exact: true }).first();

/**
 * Load `pluginId`'s bundle with the engine's own first envelope for `relative`
 * (the counter's first message, @1), wait for `text` to be drawn.
 */
async function open(
  page: Page,
  { engine, file }: Workspace,
  serve: Serve,
  pluginId: string,
  relative: string,
  text: string
) {
  const { bundle, error } = await engine.visualizeMetadata(pluginId);
  expect(error).toBeNull();
  const first = await engine.getUpdatedParsedMetadata(file(relative));
  expect(first.error).toBeNull();
  const initial = first.pluginDataUpdateMessage!.payload;
  const harness = await serve({ bundleHtml: bundle!.body, data: initial });
  await page.goto(harness.url);
  const frame = page.frameLocator('#plugin');
  await expect(drawn(frame, text)).toBeVisible({ timeout: 10000 });
  return { frame, initial };
}

/** What a host's file watcher does on a change: ask the engine, post the message if there is one. */
async function pushUpdate(page: Page, { engine, file }: Workspace, relative: string) {
  const outcome = await engine.getUpdatedParsedMetadata(file(relative));
  if (outcome.pluginDataUpdateMessage) {
    await page.evaluate((m) => window.__mvPost(m), outcome.pluginDataUpdateMessage as unknown);
  }
  return outcome;
}

const posted = (page: Page) =>
  page.evaluate(() => window.__mvSent.filter((m) => m.type === 'PLUGIN_DATA_UPDATE').length);

test('an edit on disk that adds a node, then removes it, re-renders the UI', async ({
  page,
  workspace,
  serve,
}) => {
  const { frame, initial } = await open(
    page,
    workspace,
    serve,
    'schema',
    SCHEMA_A,
    'SchemaTestA__c'
  );
  await expect(drawn(frame, 'SchemaTestC__c')).toHaveCount(0);

  // Edit: A gains a lookup to C, so C joins the graph.
  await workspace.write(RELATES_C, RELATES_C_XML);
  const added = await pushUpdate(page, workspace, SCHEMA_A);
  expect(added.error).toBeNull();
  await expect(drawn(frame, 'SchemaTestC__c')).toBeVisible({ timeout: 5000 });
  await expect(drawn(frame, 'SchemaTestA__c')).toBeVisible();

  // Edit again: the lookup goes, and so does C.
  await workspace.remove(RELATES_C);
  const removed = await pushUpdate(page, workspace, SCHEMA_A);
  expect(removed.error).toBeNull();
  await expect(drawn(frame, 'SchemaTestC__c')).toHaveCount(0, { timeout: 5000 });
  await expect(drawn(frame, 'SchemaTestA__c')).toBeVisible();

  // Each save produced one message, and no fileId repeats the initial one.
  expect(await posted(page)).toBe(2);
  const ids = [
    initial,
    added.pluginDataUpdateMessage!.payload,
    removed.pluginDataUpdateMessage!.payload,
  ].map((p) => p.fileId);
  expect(ids).toEqual([1, 2, 3].map((n) => `${workspace.file(SCHEMA_A)}@${n}`));
});

test('an edit that breaks the file gives an error and no message; the fix re-renders', async ({
  page,
  workspace,
  serve,
}) => {
  const { frame } = await open(page, workspace, serve, 'flexipage', PAGE, 'Account Record Page');
  const good = await readFile(workspace.file(PAGE), 'utf-8');
  const broken = await readFile(workspace.file(MALFORMED), 'utf-8');

  await workspace.write(PAGE, broken);
  const failed = await pushUpdate(page, workspace, PAGE);
  // The error comes back to the host, and there is nothing to post.
  expect(failed.error?.category).toBe(ErrorCategory.Parsing);
  expect(failed.pluginDataUpdateMessage).toBeNull();
  expect(await posted(page)).toBe(0);

  // Fix it (and change the label, so a re-render is visible).
  await workspace.write(
    PAGE,
    good.replace(
      '<masterLabel>Account Record Page</masterLabel>',
      '<masterLabel>Fixed Page</masterLabel>'
    )
  );
  const fixed = await pushUpdate(page, workspace, PAGE);
  expect(fixed.error).toBeNull();
  // The new label is drawn. (The old text can still show: the view also derives a title from the file name.)
  await expect(drawn(frame, 'Fixed Page')).toBeVisible({ timeout: 5000 });
});

test('a delete gives an error and no message; a re-create re-renders', async ({
  page,
  workspace,
  serve,
}) => {
  const { frame } = await open(page, workspace, serve, 'flexipage', PAGE, 'Account Record Page');
  const good = await readFile(workspace.file(PAGE), 'utf-8');

  await workspace.remove(PAGE);
  const deleted = await pushUpdate(page, workspace, PAGE);
  expect(deleted.error?.category).toBe(ErrorCategory.Dependency);
  expect(deleted.pluginDataUpdateMessage).toBeNull();
  expect(await posted(page)).toBe(0);

  await workspace.write(
    PAGE,
    good.replace(
      '<masterLabel>Account Record Page</masterLabel>',
      '<masterLabel>Recreated Page</masterLabel>'
    )
  );
  const recreated = await pushUpdate(page, workspace, PAGE);
  expect(recreated.error).toBeNull();
  await expect(drawn(frame, 'Recreated Page')).toBeVisible({ timeout: 5000 });
});
