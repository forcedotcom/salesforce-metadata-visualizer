/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — runs the VS Code CLI without a shell.
 *
 * On Windows the stock launcher is `bin/code.cmd`. Node cannot spawn a `.cmd`
 * without a shell (CVE-2024-27980), and a shell would parse the args
 * (they can hold env-controlled paths like `E2E_VSIX`). So on Windows we do
 * what `code.cmd` does: run `Code.exe resources/app/out/cli.js <args>` with
 * `ELECTRON_RUN_AS_NODE=1`. Every arg stays one argv element.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { resolveCliArgsFromVSCodeExecutablePath } from '@vscode/test-electron';

export interface CliInvocation {
  command: string;
  /** Leading args only (Windows: the cli.js path; elsewhere none). No `--extensions-dir` or `--user-data-dir`: the caller passes those. */
  args: string[];
  /** Extra env only. The caller merges it with its own allowlisted env. */
  env: Record<string, string>;
}

const CLI_JS = path.join('resources', 'app', 'out', 'cli.js');
const LAUNCHER_CLI_JS = /"%~dp0\.\.\\([^"]*resources\\app\\out\\cli\.js)"/i;

/**
 * Reads the launcher script in `bin/` as text (never runs it) and pulls out the cli.js path.
 * The launcher holds `"%~dp0..\\<hash>\\resources\\app\\out\\cli.js"`. Returns it only if the file exists.
 */
function cliJsFromLauncher(exeDir: string): string | undefined {
  let names: string[] = [];
  try {
    names = fs
      .readdirSync(path.join(exeDir, 'bin'))
      .filter((n) => /^code(-insiders)?\.cmd$/i.test(n));
  } catch {
    return undefined;
  }
  for (const name of names) {
    try {
      const text = fs.readFileSync(path.join(exeDir, 'bin', name), 'utf8');
      const match = LAUNCHER_CLI_JS.exec(text);
      const parts = match?.[1].split('\\');
      if (parts && !parts.includes('..')) {
        const candidate = path.join(exeDir, ...parts);
        if (fs.existsSync(candidate)) {
          return candidate;
        }
      }
    } catch {
      // Unreadable launcher: try the next source.
    }
  }
  return undefined;
}

/**
 * Finds `cli.js`: the root layout, then the path the launcher names,
 * then a commit-hash subdir (newer Windows builds). Several hashed subdirs is an error.
 */
function findCliJs(exeDir: string): string {
  const tried: string[] = [];
  const root = path.join(exeDir, CLI_JS);
  tried.push(root);
  if (fs.existsSync(root)) {
    return root;
  }

  const fromLauncher = cliJsFromLauncher(exeDir);
  if (fromLauncher) {
    return fromLauncher;
  }

  let subdirs: string[] = [];
  try {
    subdirs = fs
      .readdirSync(exeDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch {
    // Unreadable dir: fall through to the error below.
  }
  const found: string[] = [];
  for (const name of subdirs) {
    const candidate = path.join(exeDir, name, CLI_JS);
    tried.push(candidate);
    if (fs.existsSync(candidate)) {
      found.push(candidate);
    }
  }
  if (found.length > 1) {
    throw new Error(
      `More than one VS Code cli.js found, cannot tell which is current:\n${found.map((p) => `  - ${p}`).join('\n')}`
    );
  }
  if (found.length === 1) {
    return found[0];
  }
  throw new Error(`VS Code cli.js not found. Tried:\n${tried.map((p) => `  - ${p}`).join('\n')}`);
}

/**
 * Turns the path from `downloadAndUnzipVSCode` into a spawnable command.
 * No profile args: provision.ts passes its own `--extensions-dir` and `--user-data-dir`.
 */
export function resolveCliInvocation(
  reported: string,
  platform: NodeJS.Platform = process.platform
): CliInvocation {
  if (platform === 'win32') {
    return {
      command: reported,
      args: [findCliJs(path.dirname(reported))],
      env: { ELECTRON_RUN_AS_NODE: '1' },
    };
  }
  const [command, ...args] = resolveCliArgsFromVSCodeExecutablePath(reported, {
    platform: platform === 'darwin' ? 'darwin' : 'linux-x64',
    reuseMachineInstall: true,
  });
  return { command, args, env: {} };
}

/** Runs the CLI. No shell, no verbatim args: each entry in `args` is one argv element. */
export function runCli(
  inv: CliInvocation,
  args: string[],
  baseEnv: Record<string, string>,
  timeoutMs = 300_000
): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(inv.command, [...inv.args, ...args], {
    encoding: 'utf8',
    env: { ...baseEnv, ...inv.env },
    timeout: timeoutMs,
  });
  // Keep a timeout or signal in stderr, even when the child wrote output first.
  const stderr = [
    result.stderr ?? '',
    result.error ? String(result.error) : '',
    result.signal ? `signal ${result.signal}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  return { status: result.status, stdout: result.stdout ?? '', stderr };
}
