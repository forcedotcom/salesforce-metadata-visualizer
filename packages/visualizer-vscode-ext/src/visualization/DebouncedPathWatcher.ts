/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { ILogger } from '@salesforce/metadata-core-sdk';

/**
 * Split an absolute file path into its directory and basename without depending
 * on Node's `path` module (banned in this platform layer by the architecture
 * rules). Handles both POSIX and Windows separators.
 */
function splitPath(filePath: string): { dir: string; base: string } {
  const idx = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'));
  return idx >= 0
    ? { dir: filePath.slice(0, idx), base: filePath.slice(idx + 1) }
    : { dir: '', base: filePath };
}

/**
 * A generic on-disk file watcher: watch a set of absolute paths and invoke a
 * debounced callback whenever any of them is created, changed, or deleted.
 *
 * This is deliberately a pure mechanism — it knows nothing about visualization,
 * re-rendering, or any caller state. Callers push in the paths to watch and a
 * zero-arg callback describing what to do; the watcher owns only the VS Code
 * `FileSystemWatcher` resources, the debounce timer, and error containment. That
 * keeps callers (e.g. the visualization engine) agnostic of file-watching: how
 * we watch and debounce can change here without touching them.
 *
 * Lifecycle: {@link watch} is idempotent and re-armable — it tears down any prior
 * watchers/timer first, so it is safe to call on every render. {@link dispose}
 * tears everything down and leaves the instance re-armable via {@link watch}.
 */
export class DebouncedPathWatcher {
  /**
   * Upper bound on how many paths we'll arm watchers for in a single {@link watch}
   * call. One VS Code FileSystemWatcher is created per path, so a plugin that
   * (mistakenly) returns thousands of dependent paths could otherwise exhaust
   * watcher handles. Paths beyond this cap are dropped with a warning.
   */
  private static readonly MAX_WATCHED_PATHS = 500;

  private watchers: vscode.FileSystemWatcher[] = [];
  private debounceTimer?: ReturnType<typeof setTimeout>;
  private generation = 0;

  constructor(
    private readonly logger: ILogger,
    private readonly debounceMs: number = 150
  ) {}

  /**
   * (Re)watch the given absolute paths. On any create/change/delete of a watched
   * path, {@link onChange} is invoked once after a quiet period of `debounceMs`
   * (coalescing bursts, e.g. an agent touching several files at once).
   *
   * Idempotent: any previously-armed watchers and pending callback are torn down
   * first. A no-op when `paths` is empty.
   *
   * @param paths Absolute file paths to watch.
   * @param onChange Invoked (debounced) when any watched path changes. May be
   *   async; a rejection is caught and logged so it never escapes the watcher.
   */
  watch(paths: string[], onChange: () => void | Promise<void>): void {
    this.dispose();
    const generation = this.generation;

    if (paths.length === 0) {
      return;
    }

    // Bound the number of watchers a single call can arm (see MAX_WATCHED_PATHS).
    let watchPaths = paths;
    if (paths.length > DebouncedPathWatcher.MAX_WATCHED_PATHS) {
      this.logger.warn(
        `[PathWatcher] ${paths.length} paths requested; capping at ` +
          `${DebouncedPathWatcher.MAX_WATCHED_PATHS}. Remaining paths will not be watched.`
      );
      watchPaths = paths.slice(0, DebouncedPathWatcher.MAX_WATCHED_PATHS);
    }

    // One watcher per path via RelativePattern(<dir>, <basename>). A
    // RelativePattern with an absolute base reliably fires for files outside the
    // open workspace folder (a bare absolute-path glob string does not), and one
    // watcher per path avoids brace-glob metacharacter pitfalls in the paths.
    for (const filePath of watchPaths) {
      const { dir, base } = splitPath(filePath);
      const pattern = new vscode.RelativePattern(vscode.Uri.file(dir), base);
      const watcher = vscode.workspace.createFileSystemWatcher(pattern);
      const handler = (uri: vscode.Uri) => this.scheduleChange(uri, onChange, generation);
      watcher.onDidChange(handler);
      watcher.onDidCreate(handler);
      watcher.onDidDelete(handler);
      this.watchers.push(watcher);
    }
  }

  /**
   * Tear down all watchers and cancel any pending debounced callback. Idempotent;
   * the instance can be re-armed afterwards via {@link watch}.
   */
  dispose(): void {
    this.generation += 1;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = undefined;
    }
    for (const watcher of this.watchers) {
      watcher.dispose();
    }
    this.watchers = [];
  }

  /** Debounce a change event, then fire the callback with errors contained. */
  private scheduleChange(
    changedUri: vscode.Uri,
    onChange: () => void | Promise<void>,
    generation: number
  ): void {
    if (generation !== this.generation) {
      return;
    }
    this.logger.debug(`[PathWatcher] Path changed on disk: ${this.describePath(changedUri)}`);

    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = setTimeout(() => {
      if (generation !== this.generation) {
        return;
      }
      this.debounceTimer = undefined;
      void Promise.resolve()
        .then(onChange)
        .catch(() => this.logger.warn('[PathWatcher] change callback failed'));
    }, this.debounceMs);
  }

  /** Return a workspace-relative path, falling back to the basename for external files. */
  private describePath(uri: vscode.Uri): string {
    const relative = vscode.workspace.asRelativePath(uri, false);
    return /^(?:[A-Za-z]:[\\/]|[\\/])/.test(relative) ? splitPath(uri.fsPath).base : relative;
  }
}
