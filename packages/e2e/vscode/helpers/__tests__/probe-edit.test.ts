/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * The probe's `edit` op against a mock `vscode`. A rejected edit or save must throw, so the
 * probe replies `{ ok: false }` and `Probe.edit()` fails at the mutation, not as a later UI timeout.
 */
import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';

interface EditDeps {
  vscode: unknown;
  readFile: (file: string) => string;
  savedOriginals: Map<string, string>;
}
type Edit = (request: { path: string; text: string; save?: boolean }) => Promise<unknown>;

const { createEdit } = createRequire(import.meta.url)('../../probe-ext/edit.cjs') as {
  createEdit: (deps: EditDeps) => Edit;
};

const FILE = '/ws/force-app/main/default/objects/Account/Account.object-meta.xml';

/** A `vscode` with just what `edit` touches; `applyEdit` and `save` answer as told. */
const mockVSCode = ({ applied, saved }: { applied: boolean; saved: boolean }) => {
  const calls: string[] = [];
  const document = {
    uri: { fsPath: FILE },
    getText: () => '<old/>',
    positionAt: (offset: number) => offset,
    save: async () => {
      calls.push('save');
      return saved;
    },
  };
  const vscode = {
    Uri: { file: (p: string) => ({ fsPath: p }) },
    Range: class {
      constructor(
        readonly start: number,
        readonly end: number
      ) {}
    },
    WorkspaceEdit: class {
      replace(): void {
        calls.push('replace');
      }
    },
    workspace: {
      openTextDocument: async () => document,
      applyEdit: async () => {
        calls.push('applyEdit');
        return applied;
      },
    },
  };
  return { vscode, calls };
};

const editWith = (answers: { applied: boolean; saved: boolean }) => {
  const { vscode, calls } = mockVSCode(answers);
  const savedOriginals = new Map<string, string>();
  const edit = createEdit({ vscode, readFile: () => '<old/>', savedOriginals });
  return { edit, calls, savedOriginals };
};

test('a rejected edit throws and never saves', async () => {
  const { edit, calls } = editWith({ applied: false, saved: true });
  await expect(edit({ path: FILE, text: '<new/>', save: true })).rejects.toThrow(
    /applyEdit rejected/
  );
  expect(calls).toEqual(['replace', 'applyEdit']);
});

test('a failed save throws, and the original is still kept for reset', async () => {
  const { edit, savedOriginals } = editWith({ applied: true, saved: false });
  await expect(edit({ path: FILE, text: '<new/>', save: true })).rejects.toThrow(/save\(\) failed/);
  expect(savedOriginals.get(FILE)).toBe('<old/>');
});

test('an unsaved edit does not save and keeps no original', async () => {
  const { edit, calls, savedOriginals } = editWith({ applied: true, saved: false });
  await expect(edit({ path: FILE, text: '<new/>' })).resolves.toEqual({
    applied: true,
    saved: false,
  });
  expect(calls).toEqual(['replace', 'applyEdit']);
  expect(savedOriginals.size).toBe(0);
});

test('an accepted edit and save resolve', async () => {
  const { edit, calls } = editWith({ applied: true, saved: true });
  await expect(edit({ path: FILE, text: '<new/>', save: true })).resolves.toEqual({
    applied: true,
    saved: true,
  });
  expect(calls).toEqual(['replace', 'applyEdit', 'save']);
});
