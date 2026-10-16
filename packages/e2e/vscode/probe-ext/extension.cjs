/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — test-only probe for the VS Code lane.
 *
 * Playwright can see the workbench DOM but not the extension host. This
 * extension is the other half: it answers JSON requests the tests drop into
 * `$E2E_PROBE_DIR/req/<id>.json` and writes `$E2E_PROBE_DIR/res/<id>.json`.
 * Files, not a port: no listener, nothing for the sandbox to block.
 *
 * Ops:
 *   ping                          -> { ok: true }
 *   snapshot { extensions? }      -> tabs, active editor, theme kind, extension state
 *   execute { command, args? }    -> the command's result (args: { $uri: path } becomes a Uri)
 *   config { section, key, value } -> set a user setting; `reset` puts it back
 *   edit { path, text, save? }    -> replace a file's whole text in the editor model (a user edit); optionally save
 *   reset                         -> close all editors and the modal editor, clear notifications, undo `config` changes,
 *                                    and make the visualizer forget its last auto-loaded file
 *
 * Every request may carry `timeoutMs`; a bad file or a hung command gets `{ ok: false }`.
 *
 * Plain CommonJS on purpose: no build step, and the lane loads it by path.
 */
const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');

const POLL_MS = 25;
const DEFAULT_TIMEOUT_MS = 30_000;

/** Replace `{ $uri: "/abs/path" }` with a `vscode.Uri`, deeply. */
const revive = (value) => {
  if (Array.isArray(value)) {
    return value.map(revive);
  }
  if (value && typeof value === 'object') {
    if (typeof value.$uri === 'string') {
      return vscode.Uri.file(value.$uri);
    }
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, revive(v)]));
  }
  return value;
};

/** Make a command result safe to write as JSON. */
const plain = (value) => {
  try {
    return value === undefined ? null : JSON.parse(JSON.stringify(value));
  } catch {
    return String(value);
  }
};

const describeTab = (group, tab) => {
  const input = tab.input;
  const base = { label: tab.label, isActive: tab.isActive, column: group.viewColumn };
  if (input instanceof vscode.TabInputWebview) {
    return { ...base, kind: 'webview', viewType: input.viewType };
  }
  if (input instanceof vscode.TabInputText) {
    return { ...base, kind: 'text', path: input.uri.fsPath };
  }
  return { ...base, kind: 'other' };
};

const snapshot = (request) => ({
  tabs: vscode.window.tabGroups.all.flatMap((g) => g.tabs.map((t) => describeTab(g, t))),
  groups: vscode.window.tabGroups.all.length,
  dirty: vscode.workspace.textDocuments.filter((d) => d.isDirty).map((d) => d.uri.fsPath),
  activeEditor: vscode.window.activeTextEditor?.document.uri.fsPath ?? null,
  themeKind: vscode.window.activeColorTheme.kind,
  extensions: Object.fromEntries(
    (request.extensions ?? []).map((id) => {
      const ext = vscode.extensions.getExtension(id);
      return [
        id,
        ext ? { installed: true, active: ext.isActive } : { installed: false, active: false },
      ];
    })
  ),
});

/** Original values of the settings a test changed, so `reset` can restore them. */
const changed = new Map();

const setConfig = async ({ section, key, value }) => {
  const cfg = vscode.workspace.getConfiguration(section);
  const id = `${section}.${key}`;
  if (!changed.has(id)) {
    changed.set(id, { section, key, original: cfg.inspect(key)?.globalValue });
  }
  await cfg.update(key, value, vscode.ConfigurationTarget.Global);
  return { ok: true };
};

/** Disk content of files a test saved through `edit`, so `reset` can put them back. */
const savedOriginals = new Map();

const edit = async ({ path: file, text, save }) => {
  const document = await vscode.workspace.openTextDocument(vscode.Uri.file(file));
  if (save && !savedOriginals.has(file)) {
    savedOriginals.set(file, fs.readFileSync(file, 'utf8'));
  }
  const range = new vscode.Range(
    document.positionAt(0),
    document.positionAt(document.getText().length)
  );
  const change = new vscode.WorkspaceEdit();
  change.replace(document.uri, range, text);
  const applied = await vscode.workspace.applyEdit(change);
  if (applied && save) {
    await document.save();
  }
  return { applied };
};

const reset = async () => {
  // Unsaved edits are dropped first: closing a dirty editor would open a save prompt.
  for (const document of vscode.workspace.textDocuments.filter((d) => d.isDirty)) {
    await vscode.window.showTextDocument(document);
    await vscode.commands.executeCommand('workbench.action.files.revert');
  }
  await vscode.commands.executeCommand('workbench.action.closeQuickOpen');
  // The Settings editor opens as a modal, outside the editor groups. Older VS Code has no such command.
  await vscode.commands.executeCommand('workbench.action.closeModalEditor').then(
    () => undefined,
    () => undefined
  );
  await vscode.commands.executeCommand('workbench.action.closeAllGroups');
  for (const [file, content] of savedOriginals) {
    fs.writeFileSync(file, content);
  }
  savedOriginals.clear();
  await vscode.commands.executeCommand('notifications.clearAll');

  for (const { section, key, original } of changed.values()) {
    await vscode.workspace
      .getConfiguration(section)
      .update(key, original, vscode.ConfigurationTarget.Global);
  }
  changed.clear();

  // The extension remembers the last file it auto-loaded and ignores that file when it is opened
  // again, even after its tab is gone. Opening a file it cannot draw, with auto-load back off,
  // makes it forget. Without this, an auto-load test leaks into the next one.
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (folder) {
    const neutral = vscode.Uri.joinPath(folder.uri, 'sfdx-project.json');
    await vscode.window.showTextDocument(neutral, { preview: true });
    await vscode.commands.executeCommand('workbench.action.closeAllGroups');
  }
  return { ok: true };
};

const handle = async (request) => {
  switch (request.op) {
    case 'ping':
      return { ok: true };
    case 'snapshot':
      return snapshot(request);
    case 'execute':
      return {
        result: plain(
          await vscode.commands.executeCommand(request.command, ...revive(request.args ?? []))
        ),
      };
    case 'config':
      return setConfig(request);
    case 'edit':
      return edit(request);
    case 'reset':
      return reset();
    default:
      throw new Error(`Unknown probe op: ${request.op}`);
  }
};

/**
 * Give up on a request after `ms` (the test's own timeout), so a command that
 * never returns can't block the queue, `reset` included. The command keeps
 * running; only its reply is dropped.
 */
const withTimeout = (promise, ms = DEFAULT_TIMEOUT_MS) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });

const writeAtomic = (file, data) => {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
};

exports.activate = (context) => {
  const dir = process.env.E2E_PROBE_DIR;
  if (!dir) {
    return;
  }
  const reqDir = path.join(dir, 'req');
  const resDir = path.join(dir, 'res');
  fs.mkdirSync(reqDir, { recursive: true });
  fs.mkdirSync(resDir, { recursive: true });

  // One request at a time, oldest first: tests await each reply anyway.
  let busy = false;
  const poll = async () => {
    if (busy) {
      return;
    }
    busy = true;
    try {
      const files = fs
        .readdirSync(reqDir)
        .filter((f) => f.endsWith('.json'))
        .sort();
      for (const file of files) {
        const id = file.slice(0, -'.json'.length);
        const full = path.join(reqDir, file);
        let response;
        try {
          // Read and delete first: a bad file must not fail every later tick.
          const raw = fs.readFileSync(full, 'utf8');
          fs.rmSync(full, { force: true });
          const request = JSON.parse(raw);
          response = { ok: true, value: await withTimeout(handle(request), request.timeoutMs) };
        } catch (error) {
          fs.rmSync(full, { force: true });
          response = { ok: false, error: error instanceof Error ? error.message : String(error) };
        }
        writeAtomic(path.join(resDir, `${id}.json`), response);
      }
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(() => void poll(), POLL_MS);
  context.subscriptions.push({ dispose: () => clearInterval(timer) });
  writeAtomic(path.join(dir, 'ready.json'), { ready: true });
};

exports.deactivate = () => {};
