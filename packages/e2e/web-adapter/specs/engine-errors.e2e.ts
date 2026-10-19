/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — the engine's failure paths.
 *
 * No browser. A real `createWebVisualizationEngine` over a temp copy of the
 * fixture workspace and a real file system, called the way a host calls it:
 *   - an unknown plugin id comes back as an error, no bundle, and the engine
 *     still serves a valid plugin afterwards;
 *   - getParsedMetadata and getUpdatedParsedMetadata return a structured error,
 *     never throw, for a missing file, an unparseable file and a file no plugin
 *     handles; a good file works after each failure;
 *   - after dispose the async methods reject (not hang), and dispose is idempotent;
 *   - the update message from a real parse is a complete envelope.
 *
 * The engine has no file watcher: the host decides when to call
 * getUpdatedParsedMetadata. The edit-on-disk flow is in live-edit.e2e.ts.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ErrorCategory } from '@salesforce/metadata-core-sdk';
import { test, expect } from '../helpers/engine-test.js';

const SCHEMA_A = 'objects/SchemaTestA__c/SchemaTestA__c.object-meta.xml';
const FLOW = 'flows/Route_Support_Case.flow-meta.xml';

/**
 * Files that fail, each with the category the engine reports. The schema plugin
 * is left out of "missing": it scans the objects folder, so a missing object
 * file parses to an empty graph, not an error.
 */
const BAD_FILES = [
  { name: 'missing flow', file: 'flows/Nope.flow-meta.xml', category: ErrorCategory.Dependency },
  { name: 'missing agent', file: 'aiAgents/Nope.agent', category: ErrorCategory.Dependency },
  {
    name: 'missing permission set',
    file: 'permissionsets/Nope.permissionset-meta.xml',
    category: ErrorCategory.Dependency,
  },
  {
    name: 'missing flexipage',
    file: 'flexipages/Nope.flexipage-meta.xml',
    category: ErrorCategory.Dependency,
  },
  {
    name: 'unparseable XML',
    file: 'flexipages/Malformed.flexipage-meta.xml',
    category: ErrorCategory.Parsing,
  },
  {
    // The default workspace has no handler for plain JSON.
    name: 'a file no plugin handles',
    file: '../../../sfdx-project.json',
    category: ErrorCategory.Configuration,
  },
];

/** How a call ended: resolved, rejected, or still pending after 5 s (a hang). */
async function settle(call: () => Promise<unknown>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      call().then(
        (value) => ({ kind: 'resolved' as const, value }),
        (error: unknown) => ({ kind: 'rejected' as const, error })
      ),
      new Promise<{ kind: 'hung' }>((resolve) => {
        timer = setTimeout(() => resolve({ kind: 'hung' }), 5000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

test.describe('unknown plugin', () => {
  test('visualizeMetadata returns an error, no bundle, and the engine keeps working', async ({
    workspace,
  }) => {
    const { engine } = workspace;
    const bad = await engine.visualizeMetadata('does-not-exist');
    expect(bad.bundle).toBeNull();
    expect(bad.error?.category).toBe(ErrorCategory.Configuration);
    expect(bad.error?.message).toContain('No plugin found for pluginId');
    expect(bad.error?.message).toContain('does-not-exist');

    const good = await engine.visualizeMetadata('schema');
    expect(good.error).toBeNull();
    expect(good.bundle?.body).toContain('<html');
  });
});

test.describe('getParsedMetadata errors', () => {
  for (const bad of BAD_FILES) {
    test(`${bad.name}: structured error, no throw, then a good file still parses`, async ({
      workspace,
    }) => {
      const { engine, file } = workspace;
      const outcome = await engine.getParsedMetadata(file(bad.file));
      expect(outcome.result).toBeFalsy();
      expect(outcome.error?.category).toBe(bad.category);
      expect(outcome.error?.message).toBeTruthy();

      const good = await engine.getParsedMetadata(file(SCHEMA_A));
      expect(good.error).toBeNull();
      expect(good.result?.data).toBeTruthy();
    });
  }
});

test.describe('getUpdatedParsedMetadata errors', () => {
  for (const bad of BAD_FILES) {
    test(`${bad.name}: error and no message, then a good file still updates`, async ({
      workspace,
    }) => {
      const { engine, file } = workspace;
      const failed = await engine.getUpdatedParsedMetadata(file(bad.file));
      expect(failed.pluginDataUpdateMessage).toBeNull();
      expect(failed.error?.category).toBe(bad.category);

      const good = await engine.getUpdatedParsedMetadata(file(SCHEMA_A));
      expect(good.error).toBeNull();
      expect(good.pluginDataUpdateMessage?.type).toBe('PLUGIN_DATA_UPDATE');
    });
  }

  test('a failure does not use up a fileId', async ({ workspace }) => {
    const { engine, file } = workspace;
    const original = await readFile(file(FLOW), 'utf-8');
    const first = await engine.getUpdatedParsedMetadata(file(FLOW));
    await workspace.remove(FLOW);
    const failed = await engine.getUpdatedParsedMetadata(file(FLOW));
    await workspace.write(FLOW, original);
    const again = await engine.getUpdatedParsedMetadata(file(FLOW));

    expect(failed.pluginDataUpdateMessage).toBeNull();
    // The counter moves only on a message that was produced: 1, (failure), 2.
    expect(first.pluginDataUpdateMessage?.payload.fileId).toBe(`${file(FLOW)}@1`);
    expect(again.pluginDataUpdateMessage?.payload.fileId).toBe(`${file(FLOW)}@2`);
  });
});

test('the temp workspace refuses to write or delete outside its copy', async ({ workspace }) => {
  await expect(workspace.write('../../../../outside.txt', 'x')).rejects.toThrow(/outside/);
  await expect(workspace.remove('../../../../outside.txt')).rejects.toThrow(/outside/);
  // Reads may still reach the workspace root.
  expect(workspace.file('../../../sfdx-project.json')).toContain('sfdx-project.json');
});

test.describe('use after dispose', () => {
  test('async methods reject, none hangs, and dispose twice is safe', async ({ workspace }) => {
    const { engine, file } = workspace;
    engine.dispose();
    expect(() => engine.dispose()).not.toThrow();

    const calls = {
      getParsedMetadata: () => engine.getParsedMetadata(file(SCHEMA_A)),
      getUpdatedParsedMetadata: () => engine.getUpdatedParsedMetadata(file(SCHEMA_A)),
      visualizeMetadata: () => engine.visualizeMetadata('schema'),
    };
    for (const [name, call] of Object.entries(calls)) {
      const settled = await settle(call);
      expect(settled.kind, name).toBe('rejected');
      expect(String((settled as { error: unknown }).error), name).toContain('disposed');
    }
  });
});

test.describe('the data envelope from a real parse', () => {
  const FILES = [
    { id: 'schema', file: SCHEMA_A },
    { id: 'flow', file: FLOW },
    { id: 'agent', file: 'aiAgents/Support_Bot.agent' },
    { id: 'permissionset', file: 'permissionsets/Sales_Manager.permissionset-meta.xml' },
    { id: 'flexipage', file: 'flexipages/Account_Record_Page.flexipage-meta.xml' },
  ];
  for (const c of FILES) {
    test(`${c.id}: data, context, fileId and selectableNodes are all there`, async ({
      workspace,
    }) => {
      const { engine, file } = workspace;
      const { error, pluginDataUpdateMessage: message } = await engine.getUpdatedParsedMetadata(
        file(c.file)
      );
      expect(error).toBeNull();
      expect(message?.type).toBe('PLUGIN_DATA_UPDATE');
      const payload = message!.payload;
      expect(Object.keys(payload).sort()).toEqual(['context', 'data', 'fileId', 'selectableNodes']);
      expect(payload.data).toBeTruthy();
      expect(payload.context).toEqual({
        kind: 'file',
        filePath: file(c.file),
        fileName: path.basename(file(c.file)),
      });
      expect(payload.fileId).toBe(`${file(c.file)}@1`);
      // Every plugin here opts into vibe-edit: a non-empty list turns it on.
      expect(Array.isArray(payload.selectableNodes)).toBe(true);
      expect((payload.selectableNodes as unknown[]).length).toBeGreaterThan(0);
    });
  }

  test('the fileId moves on with each update of the same file', async ({ workspace }) => {
    const { engine, file } = workspace;
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const { pluginDataUpdateMessage } = await engine.getUpdatedParsedMetadata(file(SCHEMA_A));
      ids.push(pluginDataUpdateMessage!.payload.fileId);
    }
    expect(ids).toEqual([1, 2, 3].map((n) => `${file(SCHEMA_A)}@${n}`));
  });
});
