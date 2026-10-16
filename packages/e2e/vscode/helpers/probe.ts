/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — the test side of the probe extension.
 *
 * Writes a request file, waits for the reply file (see probe-ext/extension.cjs).
 * It is how a spec reads extension host state and runs commands, including the
 * hidden ones that no menu reaches.
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export interface TabInfo {
  label: string;
  isActive: boolean;
  column: number | undefined;
  kind: 'webview' | 'text' | 'other';
  viewType?: string;
  path?: string;
}

export interface Snapshot {
  tabs: TabInfo[];
  /** Editor groups, empty ones included. */
  groups: number;
  /** Paths of documents with unsaved edits, open in a tab or not. */
  dirty: string[];
  activeEditor: string | null;
  /** 1 light, 2 dark, 3 high contrast dark, 4 high contrast light. */
  themeKind: number;
  extensions: Record<string, { installed: boolean; active: boolean }>;
}

/** Marks a path in command args that the probe turns into a `vscode.Uri`. */
export const uri = (absolutePath: string): { $uri: string } => ({ $uri: absolutePath });

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export class Probe {
  constructor(private readonly dir: string) {}

  private async call<T>(request: Record<string, unknown>, timeoutMs = 30_000): Promise<T> {
    const id = `${Date.now()}-${randomUUID()}`;
    const reqFile = path.join(this.dir, 'req', `${id}.json`);
    const res = path.join(this.dir, 'res', `${id}.json`);
    // Rename into place so the probe never reads half a file.
    const tmp = path.join(this.dir, `${id}.tmp`);
    // The probe times out a bit sooner, so a hung command comes back as an error, not silence.
    await fs.promises.writeFile(
      tmp,
      JSON.stringify({ ...request, timeoutMs: Math.max(1, timeoutMs - 1_000) })
    );
    await fs.promises.rename(tmp, reqFile);
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (fs.existsSync(res)) {
        const reply = JSON.parse(await fs.promises.readFile(res, 'utf8')) as
          | { ok: true; value: T }
          | { ok: false; error: string };
        await fs.promises.rm(res, { force: true });
        if (!reply.ok) {
          throw new Error(`probe ${String(request.op)} failed: ${reply.error}`);
        }
        return reply.value;
      }
      await sleep(25);
    }
    // Drop the request and any late reply, so a stalled probe cannot run it during a later test.
    await fs.promises.rm(reqFile, { force: true });
    await fs.promises.rm(res, { force: true });
    throw new Error(`probe ${String(request.op)} got no reply in ${timeoutMs}ms`);
  }

  /** Wait until the probe extension is up. */
  async waitReady(timeoutMs = 60_000): Promise<void> {
    const ready = path.join(this.dir, 'ready.json');
    const deadline = Date.now() + timeoutMs;
    while (!fs.existsSync(ready)) {
      if (Date.now() > deadline) {
        throw new Error(`probe extension did not start in ${timeoutMs}ms`);
      }
      await sleep(100);
    }
  }

  /** Round trip to the probe. Resolves when it answers. */
  ping(timeoutMs = 20_000): Promise<unknown> {
    return this.call({ op: 'ping' }, timeoutMs);
  }

  snapshot(extensions: string[] = []): Promise<Snapshot> {
    return this.call<Snapshot>({ op: 'snapshot', extensions });
  }

  /** Run any command in the extension host. Use `uri()` for Uri args. */
  async execute<T = unknown>(command: string, args: unknown[] = []): Promise<T> {
    const reply = await this.call<{ result: T }>({ op: 'execute', command, args });
    return reply.result;
  }

  /**
   * Replace a file's whole text in the editor, as a user edit would. Unsaved
   * edits are dropped by `reset()`; with `save` the file on disk changes and
   * `reset()` restores it.
   */
  async edit(absolutePath: string, text: string, save = false): Promise<void> {
    await this.call({ op: 'edit', path: absolutePath, text, save });
  }

  /** Set a user setting. `reset()` puts it back. */
  async setConfig(section: string, key: string, value: unknown): Promise<void> {
    await this.call({ op: 'config', section, key, value });
  }

  /** Drop unsaved edits, close all editors, groups and the modal editor, clear notifications, undo `setConfig`, restore saved files. */
  async reset(): Promise<void> {
    await this.call({ op: 'reset' }, 60_000);
  }
}
