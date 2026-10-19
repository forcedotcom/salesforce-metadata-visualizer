/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Pure helpers for the extensions cache. No VS Code, no network.
 * The cache dir name carries the VS Code host, so a new host gets a fresh dir.
 */
import fs from 'node:fs';
import path from 'node:path';

export interface CliVersion {
  version: string;
  commit: string;
}

export interface HostInfo extends CliVersion {
  platform: string;
  arch: string;
}

/** Parse `code --version` output: line 1 is the version, line 2 the commit. */
export function parseCliVersion(stdout: string): CliVersion {
  const lines = stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const [version, commit] = lines;
  if (!version || !/^\d+\.\d+\.\d+/.test(version)) {
    throw new Error(
      `Unexpected "code --version" output (bad version line): ${JSON.stringify(stdout)}`
    );
  }
  if (!commit || !/^[0-9a-f]{7,40}$/i.test(commit)) {
    throw new Error(
      `Unexpected "code --version" output (bad commit line): ${JSON.stringify(stdout)}`
    );
  }
  return { version, commit };
}

const sanitize = (s: string): string => s.replace(/[^A-Za-z0-9._-]/g, '-');

/** Key for one VS Code host, e.g. `darwin-arm64-1.95.0-abcdef12`. */
export function hostCacheKey(host: HostInfo): string {
  return sanitize(`${host.platform}-${host.arch}-${host.version}-${host.commit.slice(0, 8)}`);
}

/** Extensions dir name, e.g. `extensions-source-<hostKey>[-core-<pin>]`. */
export function extensionsDirName(opts: {
  vsix: boolean;
  hostKey: string;
  coreVersion?: string;
}): string {
  const base = `extensions-${opts.vsix ? 'vsix' : 'source'}-${sanitize(opts.hostKey)}`;
  return opts.coreVersion ? `${base}-core-${sanitize(opts.coreVersion)}` : base;
}

/** Cache dir name for one host and one set of options. Platform and arch default to this machine. */
export function cacheDirFor(
  host: CliVersion,
  opts: { vsix: boolean; coreVersion?: string; platform?: string; arch?: string }
): string {
  return extensionsDirName({
    vsix: opts.vsix,
    hostKey: hostCacheKey({
      ...host,
      platform: opts.platform ?? process.platform,
      arch: opts.arch ?? process.arch,
    }),
    coreVersion: opts.coreVersion,
  });
}

/**
 * Version of the installed core extension, or undefined if missing or unreadable.
 * Dirs listed in `.obsolete` are skipped. With several left, the highest version wins.
 */
export function installedCoreVersion(
  extensionsDir: string,
  coreExtensionId: string
): string | undefined {
  try {
    let obsolete: Record<string, boolean> = {};
    try {
      obsolete = JSON.parse(
        fs.readFileSync(path.join(extensionsDir, '.obsolete'), 'utf8')
      ) as Record<string, boolean>;
    } catch {
      // Missing or corrupt: none is obsolete.
    }
    const versions = fs
      .readdirSync(extensionsDir, { withFileTypes: true })
      .filter(
        (e) => e.isDirectory() && e.name.startsWith(`${coreExtensionId}-`) && !obsolete[e.name]
      )
      .map((e) => {
        try {
          const pkg = JSON.parse(
            fs.readFileSync(path.join(extensionsDir, e.name, 'package.json'), 'utf8')
          ) as { version?: unknown };
          return typeof pkg.version === 'string' ? pkg.version : undefined;
        } catch {
          return undefined;
        }
      })
      .filter((v): v is string => !!v)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return versions.at(-1);
  } catch {
    return undefined;
  }
}

/**
 * True when core must be (re)installed.
 * Pinned: the installed version must match. Unpinned: any installed core is fine,
 * since the host version in the dir name already refreshes the cache.
 */
export function needsCoreInstall(
  extensionsDir: string,
  coreExtensionId: string,
  pinned?: string
): boolean {
  const installed = installedCoreVersion(extensionsDir, coreExtensionId);
  if (installed === undefined) {
    return true;
  }
  return pinned ? installed !== pinned : false;
}
