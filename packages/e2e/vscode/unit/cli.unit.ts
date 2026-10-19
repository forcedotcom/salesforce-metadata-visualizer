/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { resolveCliInvocation, runCli } from '../helpers/cli.js';

const CLI_SOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../helpers/cli.ts');

const tmps: string[] = [];

test.afterEach(() => {
  for (const d of tmps.splice(0)) {
    fs.rmSync(d, { recursive: true, force: true });
  }
});

function makeTmp(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-unit-'));
  tmps.push(dir);
  return dir;
}

function hasProfileArgs(args: string[]): boolean {
  return args.some((a) => a.startsWith('--extensions-dir') || a.startsWith('--user-data-dir'));
}

function touch(file: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '');
}

test.describe('resolveCliInvocation (win32)', () => {
  test('runs Code.exe with cli.js at the root layout', () => {
    const dir = makeTmp();
    const exe = path.join(dir, 'Code.exe');
    const cliJs = path.join(dir, 'resources', 'app', 'out', 'cli.js');
    touch(exe);
    touch(cliJs);

    const inv = resolveCliInvocation(exe, 'win32');

    expect(inv.command).toBe(exe);
    expect(inv.command.toLowerCase().endsWith('.cmd')).toBe(false);
    expect(inv.args[0]).toBe(cliJs);
    expect(hasProfileArgs(inv.args)).toBe(false);
    expect(inv.args.some((a) => a.toLowerCase().endsWith('.cmd'))).toBe(false);
    expect(inv.env).toEqual({ ELECTRON_RUN_AS_NODE: '1' });
  });

  test('finds cli.js under a commit-hash subdir', () => {
    const dir = makeTmp();
    const exe = path.join(dir, 'Code.exe');
    const cliJs = path.join(dir, 'abc123def', 'resources', 'app', 'out', 'cli.js');
    touch(exe);
    touch(cliJs);

    const inv = resolveCliInvocation(exe, 'win32');

    expect(inv.command).toBe(exe);
    expect(inv.args[0]).toBe(cliJs);
    expect(inv.env.ELECTRON_RUN_AS_NODE).toBe('1');
  });

  test('prefers the root layout over a hashed subdir', () => {
    const dir = makeTmp();
    const exe = path.join(dir, 'Code.exe');
    const rootCli = path.join(dir, 'resources', 'app', 'out', 'cli.js');
    touch(exe);
    touch(rootCli);
    touch(path.join(dir, 'abc123def', 'resources', 'app', 'out', 'cli.js'));

    expect(resolveCliInvocation(exe, 'win32').args[0]).toBe(rootCli);
  });

  test('follows the launcher script to the cli.js it names', () => {
    const dir = makeTmp();
    const exe = path.join(dir, 'Code.exe');
    const cliJs = path.join(dir, 'abc123', 'resources', 'app', 'out', 'cli.js');
    touch(exe);
    touch(cliJs);
    touch(path.join(dir, 'zzz999', 'resources', 'app', 'out', 'cli.js'));
    fs.mkdirSync(path.join(dir, 'bin'));
    fs.writeFileSync(
      path.join(dir, 'bin', 'code.cmd'),
      '@echo off\r\nset ELECTRON_RUN_AS_NODE=1\r\n"%~dp0..\\Code.exe" "%~dp0..\\abc123\\resources\\app\\out\\cli.js" %*\r\n'
    );

    const inv = resolveCliInvocation(exe, 'win32');

    expect(inv.command).toBe(exe);
    expect(inv.args).toEqual([cliJs]);
  });

  test('throws and lists the dirs when several hashed dirs have cli.js', () => {
    const dir = makeTmp();
    const exe = path.join(dir, 'Code.exe');
    const one = path.join(dir, 'abc123', 'resources', 'app', 'out', 'cli.js');
    const two = path.join(dir, 'def456', 'resources', 'app', 'out', 'cli.js');
    touch(exe);
    touch(one);
    touch(two);

    expect(() => resolveCliInvocation(exe, 'win32')).toThrow(/More than one/);
    expect(() => resolveCliInvocation(exe, 'win32')).toThrow(one);
    expect(() => resolveCliInvocation(exe, 'win32')).toThrow(two);
  });

  test('handles Code - Insiders.exe', () => {
    const dir = makeTmp();
    const exe = path.join(dir, 'Code - Insiders.exe');
    const cliJs = path.join(dir, 'resources', 'app', 'out', 'cli.js');
    touch(exe);
    touch(cliJs);

    const inv = resolveCliInvocation(exe, 'win32');

    expect(inv.command).toBe(exe);
    expect(inv.args[0]).toBe(cliJs);
    expect(inv.args.some((a) => a.toLowerCase().endsWith('.cmd'))).toBe(false);
    expect(inv.env.ELECTRON_RUN_AS_NODE).toBe('1');
  });

  test('throws and lists what it tried when cli.js is missing', () => {
    const dir = makeTmp();
    const exe = path.join(dir, 'Code.exe');
    touch(exe);
    fs.mkdirSync(path.join(dir, 'abc123def'));

    expect(() => resolveCliInvocation(exe, 'win32')).toThrow(/cli\.js not found/);
    expect(() => resolveCliInvocation(exe, 'win32')).toThrow(
      path.join(dir, 'resources', 'app', 'out', 'cli.js')
    );
    expect(() => resolveCliInvocation(exe, 'win32')).toThrow(
      path.join(dir, 'abc123def', 'resources', 'app', 'out', 'cli.js')
    );
  });
});

test.describe('resolveCliInvocation (non-Windows)', () => {
  test('darwin uses the bundled bin/code with no extra env', () => {
    const reported = '/tmp/vscode/Visual Studio Code.app/Contents/MacOS/Electron';
    const inv = resolveCliInvocation(reported, 'darwin');

    expect(inv.command).toBe(
      path.resolve('/tmp/vscode/Visual Studio Code.app/Contents/Resources/app/bin/code')
    );
    expect(inv.command.endsWith(path.join('Contents', 'Resources', 'app', 'bin', 'code'))).toBe(
      true
    );
    expect(inv.env).toEqual({});
    expect(hasProfileArgs(inv.args)).toBe(false);
  });

  test('linux uses bin/code with no extra env', () => {
    const inv = resolveCliInvocation('/tmp/vscode-linux-x64/code', 'linux');

    expect(inv.command.endsWith(path.join('bin', 'code'))).toBe(true);
    expect(inv.env).toEqual({});
  });
});

test.describe('runCli', () => {
  test('keeps a path with spaces as one argument and merges env', () => {
    const dir = makeTmp();
    const script = path.join(dir, 'echo-args.js');
    fs.writeFileSync(
      script,
      'process.stdout.write(JSON.stringify({ argv: process.argv.slice(2), mark: process.env.CLI_MARK }));'
    );
    const vsix = path.join(dir, 'dir with spaces', 'my ext & more (1).vsix');

    const result = runCli(
      { command: process.execPath, args: [script], env: { CLI_MARK: 'from-inv' } },
      ['--install-extension', vsix, '--force'],
      { PATH: process.env.PATH ?? '' }
    );

    expect(result.status).toBe(0);
    const out = JSON.parse(result.stdout) as { argv: string[]; mark: string };
    expect(out.argv).toEqual(['--install-extension', vsix, '--force']);
    expect(out.mark).toBe('from-inv');
  });
});

test.describe('runCli timeout', () => {
  test('keeps the timeout in stderr', () => {
    const result = runCli(
      { command: process.execPath, args: ['-e', 'setTimeout(()=>{},5000)'], env: {} },
      [],
      { PATH: process.env.PATH ?? '' },
      200
    );

    expect(result.status).toBeNull();
    expect(result.stderr).toMatch(/ETIMEDOUT|SIGTERM/);
  });
});

test.describe('cli.ts source', () => {
  test('never uses a shell or executes a .cmd', () => {
    const source = fs.readFileSync(CLI_SOURCE, 'utf8');
    // Strip comments so the explanation in the header does not trip the checks.
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

    expect(code).not.toMatch(/shell\s*:/);
    expect(code).not.toMatch(/windowsVerbatimArguments/);
    expect(code).not.toMatch(/cmd\s*\/c/i);
    expect(code).not.toMatch(/\.cmd['"`]/);
    // spawnSync is the only child_process use: one mention, one exact named import, no require.
    expect(code.match(/child_process/g) ?? []).toHaveLength(1);
    expect(code).toMatch(/import\s*\{\s*spawnSync\s*\}\s*from\s*'node:child_process';/);
    expect(code).not.toMatch(/\brequire\s*\(/);
  });
});
