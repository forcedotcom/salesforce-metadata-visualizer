/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * E2E BASELINE (PRs touching this get the `e2e:tests-changed` label) — gets a real VS Code ready to launch.
 *
 * `@vscode/test-electron` only downloads VS Code and installs extensions here;
 * Playwright drives it (see launch.ts). Steps:
 *   1. Download VS Code (cached under `.vscode-test/`). `E2E_VSCODE_VERSION` pins it, default `stable`.
 *   2. Install the real `salesforce.salesforcedx-vscode-core` from the marketplace.
 *      The visualizer needs it for the Salesforce workspace context.
 *   3. If `E2E_VSIX` is set, install that packaged VSIX too (the release lane tests what ships).
 *      Otherwise the extension loads from source through `--extensionDevelopmentPath`.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  downloadAndUnzipVSCode,
  resolveCliArgsFromVSCodeExecutablePath,
} from '@vscode/test-electron';
import { CACHE_DIR, EXTENSION_PATH, PROVISION_FILE } from './paths.js';

export const CORE_EXTENSION_ID = 'salesforce.salesforcedx-vscode-core';

export interface Provision {
  /** The Electron binary Playwright launches. */
  executablePath: string;
  /** The `code` CLI used to install extensions. */
  cliPath: string;
  cliArgs: string[];
  version: string;
  /** Cached extensions dir with the core extension (and the VSIX, if any). Sessions copy it, never use it directly. */
  extensionsDir: string;
  /** Absolute path of the VSIX under test, or undefined to load from source. */
  vsix?: string;
}

/**
 * The real binary inside a VS Code download. `@vscode/test-electron` still
 * returns `MacOS/Electron` on macOS, but current builds ship `MacOS/Code`.
 */
export const resolveElectronBinary = (reported: string): string => {
  const dir = path.dirname(reported);
  const candidates = [reported, path.join(dir, 'Code'), path.join(dir, 'Electron')];
  const found = candidates.find((c) => fs.existsSync(c));
  if (!found) {
    throw new Error(`No VS Code binary found. Tried: ${candidates.join(', ')}`);
  }
  return found;
};

const run = (cliPath: string, args: string[]): void => {
  // `code` on Linux/macOS is a shell launcher; running it as node would break it.
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const result = spawnSync(cliPath, args, { encoding: 'utf8', env, timeout: 300_000 });
  if (result.status !== 0) {
    throw new Error(
      `code ${args.join(' ')} failed (${result.status}): ${result.stderr || result.stdout}`
    );
  }
};

/** Retry: the marketplace is a network call. */
const runWithRetry = (cliPath: string, args: string[], attempts = 3): void => {
  for (let i = 1; ; i++) {
    try {
      run(cliPath, args);
      return;
    } catch (error) {
      if (i >= attempts) {
        throw error;
      }
    }
  }
};

export const provisionVSCode = async (): Promise<Provision> => {
  const requested = process.env.E2E_VSCODE_VERSION || 'stable';
  const vsix = process.env.E2E_VSIX ? path.resolve(process.env.E2E_VSIX) : undefined;
  if (vsix && !fs.existsSync(vsix)) {
    throw new Error(`E2E_VSIX does not exist: ${vsix}`);
  }
  if (!vsix && !fs.existsSync(path.join(EXTENSION_PATH, 'dist/extension.cjs'))) {
    throw new Error(
      'The extension is not built. Run "npm run compile -w salesforcedx-metadata-visualizer-vscode" first, or set E2E_VSIX.'
    );
  }

  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const reported = await downloadAndUnzipVSCode({ cachePath: CACHE_DIR, version: requested });
  const executablePath = resolveElectronBinary(reported);
  const [cliPath, ...cliArgs] = resolveCliArgsFromVSCodeExecutablePath(reported);

  // Source runs and VSIX runs never share an extensions dir, so one can't leak into the other.
  const extensionsDir = path.join(CACHE_DIR, vsix ? 'extensions-vsix' : 'extensions-source');
  // Throwaway: the CLI writes state here that the cache has no use for.
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-e2e-install-'));
  const base = [
    ...cliArgs,
    '--extensions-dir',
    extensionsDir,
    '--user-data-dir',
    userDataDir,
    '--force',
  ];
  const hasCore =
    fs.existsSync(extensionsDir) &&
    fs.readdirSync(extensionsDir).some((d) => d.startsWith(`${CORE_EXTENSION_ID}-`));
  try {
    if (!hasCore) {
      runWithRetry(cliPath, [...base, '--install-extension', CORE_EXTENSION_ID]);
    }
    if (vsix) {
      run(cliPath, [...base, '--install-extension', vsix]);
    }
  } finally {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }

  const version = /vscode-[^/\\]*?-(\d+\.\d+\.\d+)/.exec(reported)?.[1] ?? requested;
  const provision: Provision = {
    executablePath,
    cliPath,
    cliArgs,
    version,
    extensionsDir,
    vsix,
  };
  fs.writeFileSync(PROVISION_FILE, JSON.stringify(provision, null, 2));
  return provision;
};

export const readProvision = (): Provision => {
  if (!fs.existsSync(PROVISION_FILE)) {
    throw new Error('VS Code is not provisioned. The "vscode-setup" project must run first.');
  }
  return JSON.parse(fs.readFileSync(PROVISION_FILE, 'utf8')) as Provision;
};
