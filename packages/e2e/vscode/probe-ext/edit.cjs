/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — the probe's `edit` op.
 *
 * Its own file, with `vscode` passed in, so `helpers/__tests__/` can run it against a mock.
 * A rejected edit or save throws: the probe replies `{ ok: false }` and `Probe.edit()` fails
 * right there, not later as a UI timeout.
 */

/**
 * @param {{ vscode: typeof import('vscode'), readFile: (file: string) => string, savedOriginals: Map<string, string> }} deps
 *   `savedOriginals` gets the disk content of each file before its first save, so `reset` can put it back.
 */
exports.createEdit =
  ({ vscode, readFile, savedOriginals }) =>
  async ({ path: file, text, save }) => {
    const document = await vscode.workspace.openTextDocument(vscode.Uri.file(file));
    if (save && !savedOriginals.has(file)) {
      savedOriginals.set(file, readFile(file));
    }
    const range = new vscode.Range(
      document.positionAt(0),
      document.positionAt(document.getText().length)
    );
    const change = new vscode.WorkspaceEdit();
    change.replace(document.uri, range, text);
    if (!(await vscode.workspace.applyEdit(change))) {
      throw new Error(`workspace.applyEdit rejected the edit to ${file}`);
    }
    if (save && !(await document.save())) {
      throw new Error(`document.save() failed for ${file}`);
    }
    return { applied: true, saved: !!save };
  };
