/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { DebouncedPathWatcher } from '../DebouncedPathWatcher';
import type { ILogger } from '@salesforce/metadata-core-sdk';

interface MockWatcher {
  onDidChange: jest.Mock;
  onDidCreate: jest.Mock;
  onDidDelete: jest.Mock;
  dispose: jest.Mock;
}

function makeLogger(): ILogger {
  return {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
    success: jest.fn(),
    createChild: jest.fn(),
  } as unknown as ILogger;
}

/** Return the most recently created mock watcher. */
function lastWatcher(): MockWatcher {
  const results = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.results;
  return results[results.length - 1].value as MockWatcher;
}

describe('DebouncedPathWatcher', () => {
  let logger: ILogger;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    logger = makeLogger();
    (vscode.workspace.createFileSystemWatcher as jest.Mock).mockImplementation(() => ({
      onDidChange: jest.fn(),
      onDidCreate: jest.fn(),
      onDidDelete: jest.fn(),
      dispose: jest.fn(),
    }));
    (vscode.workspace as unknown as { asRelativePath: jest.Mock }).asRelativePath = jest.fn(
      (uri: { fsPath: string }) => uri.fsPath
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('creates one watcher per path using a RelativePattern base + basename', () => {
    const watcher = new DebouncedPathWatcher(logger);
    watcher.watch(['/proj/a.object-meta.xml', '/proj/nested/b.field-meta.xml'], jest.fn());

    expect(vscode.workspace.createFileSystemWatcher).toHaveBeenCalledTimes(2);
    const patterns = (vscode.workspace.createFileSystemWatcher as jest.Mock).mock.calls.map(
      (c) => c[0] as vscode.RelativePattern
    );
    expect(patterns[0]).toBeInstanceOf(vscode.RelativePattern);
    expect(patterns[0].pattern).toBe('a.object-meta.xml');
    expect((patterns[0].base as unknown as { fsPath: string }).fsPath).toBe('/proj');
    expect(patterns[1].pattern).toBe('b.field-meta.xml');
    expect((patterns[1].base as unknown as { fsPath: string }).fsPath).toBe('/proj/nested');
  });

  it('is a no-op when given no paths', () => {
    const watcher = new DebouncedPathWatcher(logger);
    watcher.watch([], jest.fn());
    expect(vscode.workspace.createFileSystemWatcher).not.toHaveBeenCalled();
  });

  it('wires create/change/delete to a single debounced callback', async () => {
    const onChange = jest.fn();
    const watcher = new DebouncedPathWatcher(logger, 150);
    watcher.watch(['/proj/a.xml'], onChange);

    const w = lastWatcher();
    // Fire several events within the debounce window.
    w.onDidChange.mock.calls[0][0]({ fsPath: '/proj/a.xml' });
    w.onDidChange.mock.calls[0][0]({ fsPath: '/proj/a.xml' });
    w.onDidCreate.mock.calls[0][0]({ fsPath: '/proj/a.xml' });

    expect(onChange).not.toHaveBeenCalled();
    // advanceTimersByTimeAsync fires the timer AND flushes the microtask that
    // the debounce schedules the callback on.
    await jest.advanceTimersByTimeAsync(150);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('logs workspace-relative paths instead of absolute filesystem paths', () => {
    (vscode.workspace.asRelativePath as jest.Mock).mockReturnValue(
      'objects/Account.object-meta.xml'
    );
    const watcher = new DebouncedPathWatcher(logger, 150);
    watcher.watch(['/Users/example/project/objects/Account.object-meta.xml'], jest.fn());

    lastWatcher().onDidChange.mock.calls[0][0]({
      fsPath: '/Users/example/project/objects/Account.object-meta.xml',
    });

    expect(logger.debug).toHaveBeenCalledWith(
      '[PathWatcher] Path changed on disk: objects/Account.object-meta.xml'
    );
  });

  it('logs only the basename for external POSIX, drive-letter, and UNC paths', () => {
    for (const path of [
      '/Users/example/external/Account.object-meta.xml',
      'C:\\Users\\example\\external\\Account.object-meta.xml',
      '\\\\server\\share\\external\\Account.object-meta.xml',
    ]) {
      const watcher = new DebouncedPathWatcher(logger, 150);
      watcher.watch([path], jest.fn());

      lastWatcher().onDidChange.mock.calls[0][0]({ fsPath: path });
    }

    expect(logger.debug).toHaveBeenCalledWith(
      '[PathWatcher] Path changed on disk: Account.object-meta.xml'
    );
  });

  it('re-arming via watch() disposes the previous watchers and cancels pending callback', async () => {
    const first = jest.fn();
    const watcher = new DebouncedPathWatcher(logger, 150);
    watcher.watch(['/proj/a.xml'], first);

    const firstWatcher = lastWatcher();
    firstWatcher.onDidChange.mock.calls[0][0]({ fsPath: '/proj/a.xml' });

    // Re-arm before the debounce fires.
    const second = jest.fn();
    watcher.watch(['/proj/b.xml'], second);

    expect(firstWatcher.dispose).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(150);
    // The first (superseded) callback must not fire.
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
  });

  it('ignores an event emitted by a watcher that was already re-armed', async () => {
    const first = jest.fn();
    const watcher = new DebouncedPathWatcher(logger, 150);
    watcher.watch(['/proj/a.xml'], first);
    const firstWatcher = lastWatcher();

    watcher.watch(['/proj/b.xml'], jest.fn());
    firstWatcher.onDidChange.mock.calls[0][0]({ fsPath: '/proj/a.xml' });

    await jest.advanceTimersByTimeAsync(150);
    expect(first).not.toHaveBeenCalled();
  });

  it('dispose() tears down watchers and cancels a pending callback; is idempotent', async () => {
    const onChange = jest.fn();
    const watcher = new DebouncedPathWatcher(logger, 150);
    watcher.watch(['/proj/a.xml'], onChange);

    const w = lastWatcher();
    w.onDidChange.mock.calls[0][0]({ fsPath: '/proj/a.xml' });

    watcher.dispose();
    watcher.dispose(); // second call must not throw

    expect(w.dispose).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(150);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('contains a rejected async callback (logs, does not throw)', async () => {
    const onChange = jest.fn().mockRejectedValue(new Error('boom'));
    const watcher = new DebouncedPathWatcher(logger, 150);
    watcher.watch(['/proj/a.xml'], onChange);

    lastWatcher().onDidChange.mock.calls[0][0]({ fsPath: '/proj/a.xml' });
    // Fire the debounce timer and flush the (rejected) callback microtasks so
    // the .catch runs.
    await jest.advanceTimersByTimeAsync(150);

    expect(logger.warn).toHaveBeenCalledWith('[PathWatcher] change callback failed');
  });
});
