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
 *   reset                         -> close all editors, clear notifications, undo `config` changes
 *
 * Every request may carry `timeoutMs`; a bad file or a hung command gets `{ ok: false }`.
 *
 * Plain CommonJS on purpose: no build step, and the lane loads it by path.
 */
const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');

const POLL_MS = 25;
const DEFAULT_TIMEOUT_MS = 20_000;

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

const reset = async () => {
  await vscode.commands.executeCommand('workbench.action.closeAllGroups');
  await vscode.commands.executeCommand('notifications.clearAll');
  for (const { section, key, original } of changed.values()) {
    await vscode.workspace
      .getConfiguration(section)
      .update(key, original, vscode.ConfigurationTarget.Global);
  }
  changed.clear();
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
