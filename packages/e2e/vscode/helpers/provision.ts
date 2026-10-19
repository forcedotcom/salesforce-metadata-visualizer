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
 *      The visualizer needs it for the Salesforce workspace context. `E2E_CORE_VERSION` pins it, default latest.
 *      The cache is keyed on the VS Code build (version, commit, platform, arch), so a new host gets a fresh core.
 *   3. If `E2E_VSIX` is set, install that packaged VSIX too (the release lane tests what ships).
 *      Otherwise the extension loads from source through `--extensionDevelopmentPath`.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { downloadAndUnzipVSCode } from '@vscode/test-electron';
import { resolveElectronBinary } from './binary.js';
import { cacheDirFor, installedCoreVersion, needsCoreInstall, parseCliVersion } from './cache.js';
import { resolveCliInvocation, runCli, type CliInvocation } from './cli.js';
import { CACHE_DIR, EXTENSION_PATH, PROVISION_FILE } from './paths.js';

export const CORE_EXTENSION_ID = 'salesforce.salesforcedx-vscode-core';

/** Env vars VS Code needs to start and reach the marketplace. Matched case-insensitively (Windows). */
const ENV_ALLOW = new Set([
  'PATH',
  'HOME',
  'USER',
  'LOGNAME',
  'SHELL',
  'LANG',
  'DISPLAY',
  // xvfb-run writes an xauth file and points XAUTHORITY at it. Without it the display refuses Electron.
  'XAUTHORITY',
  'WAYLAND_DISPLAY',
  'TMPDIR',
  'TEMP',
  'TMP',
  'CI',
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'NO_PROXY',
  'NODE_EXTRA_CA_CERTS',
  'SYSTEMROOT',
  'WINDIR',
  'COMSPEC',
  'PATHEXT',
  'USERPROFILE',
  'APPDATA',
  'LOCALAPPDATA',
  'PROGRAMDATA',
]);
const ENV_ALLOW_PREFIXES = ['XDG_', 'LC_'];

/**
 * Env for VS Code and its CLI: an allowlist, not `process.env`. CI env holds
 * tokens, and the marketplace extension and plugin code run in this process.
 */
export const vscodeEnv = (extra: Record<string, string> = {}): Record<string, string> => {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    const upper = key.toUpperCase();
    if (
      value !== undefined &&
      (ENV_ALLOW.has(upper) || ENV_ALLOW_PREFIXES.some((p) => upper.startsWith(p)))
    ) {
      env[key] = value;
    }
  }
  return { ...env, ...extra };
};

export interface Provision {
  /** The Electron binary Playwright launches. */
  executablePath: string;
  /** How to run the `code` CLI that installs extensions. Never goes through a shell. */
  cli: CliInvocation;
  /** The VS Code version, as the CLI reports it. */
  version: string;
  /** The `salesforcedx-vscode-core` version in the cache. */
  coreVersion: string;
  /** Cached extensions dir with the core extension (and the VSIX, if any). Sessions copy it, never use it directly. */
  extensionsDir: string;
  /** Absolute path of the VSIX under test, or undefined to load from source. */
  vsix?: string;
}

const run = (cli: CliInvocation, args: string[]): string => {
  const result = runCli(cli, args, vscodeEnv());
  if (result.status !== 0) {
    throw new Error(
      `code ${args.join(' ')} failed (${result.status}): ${result.stderr || result.stdout}`
    );
  }
  return result.stdout;
};

/** Retry with a growing wait: the marketplace is a network call. */
const runWithRetry = async (cli: CliInvocation, args: string[], attempts = 3): Promise<void> => {
  for (let i = 1; ; i++) {
    try {
      run(cli, args);
      return;
    } catch (error) {
      if (i >= attempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 2_000 * i));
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
      'The extension is not built. Run "npm run build:core-sdk && npm run build:framework && npm run build:visualizer" first, or set E2E_VSIX.'
    );
  }

  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const reported = await downloadAndUnzipVSCode({ cachePath: CACHE_DIR, version: requested });
  const executablePath = resolveElectronBinary(reported);
  // Windows spawns the exe binary.ts found. Elsewhere test-electron's path only locates bin/code.
  const cli = resolveCliInvocation(process.platform === 'win32' ? executablePath : reported);

  const coreVersion = process.env.E2E_CORE_VERSION;
  // Throwaway: the CLI writes state here that the cache has no use for.
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-e2e-install-'));
  let version: string;
  let extensionsDir: string;
  let installedCore: string | undefined;
  try {
    // Ask the CLI which build this is: `stable` and `insiders` move, so the requested name can't key the cache.
    const host = parseCliVersion(run(cli, ['--user-data-dir', userDataDir, '--version']));
    version = host.version;
    // Host build, source vs VSIX, and core pin each get their own extensions dir, so none leaks into another.
    extensionsDir = path.join(CACHE_DIR, cacheDirFor(host, { vsix: !!vsix, coreVersion }));
    const base = ['--extensions-dir', extensionsDir, '--user-data-dir', userDataDir, '--force'];
    if (needsCoreInstall(extensionsDir, CORE_EXTENSION_ID, coreVersion)) {
      await runWithRetry(cli, [
        ...base,
        '--install-extension',
        coreVersion ? `${CORE_EXTENSION_ID}@${coreVersion}` : CORE_EXTENSION_ID,
      ]);
    }
    if (vsix) {
      run(cli, [...base, '--install-extension', vsix]);
    }
    installedCore = installedCoreVersion(extensionsDir, CORE_EXTENSION_ID);
  } finally {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
  if (!installedCore) {
    throw new Error(`${CORE_EXTENSION_ID} is not in ${extensionsDir} after the install.`);
  }
  if (coreVersion && installedCore !== coreVersion) {
    throw new Error(
      `${CORE_EXTENSION_ID}@${coreVersion} was requested, but ${installedCore} is in ${extensionsDir}.`
    );
  }

  const provision: Provision = {
    executablePath,
    cli,
    version,
    coreVersion: installedCore,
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
