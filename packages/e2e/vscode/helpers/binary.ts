/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Finds the real VS Code executable from the path `@vscode/test-electron` reports.
 * The reported name can be stale: macOS builds name the binary `Code`,
 * `Electron` or `Code - Insiders` depending on the version.
 */
import fs from 'node:fs';
import path from 'node:path';

/** Reads `CFBundleExecutable` from the `.app` bundle's Info.plist. Returns undefined if it can't. */
const readBundleExecutable = (reported: string): string | undefined => {
  // Expected layout: <App>.app/Contents/MacOS/<name>
  const macOsDir = path.dirname(reported);
  const contentsDir = path.dirname(macOsDir);
  if (path.basename(macOsDir) !== 'MacOS' || path.basename(contentsDir) !== 'Contents') {
    return undefined;
  }
  try {
    const plist = fs.readFileSync(path.join(contentsDir, 'Info.plist'), 'utf8');
    const match = /<key>CFBundleExecutable<\/key>\s*<string>([^<]+)<\/string>/.exec(plist);
    return match?.[1].trim() || undefined;
  } catch {
    return undefined;
  }
};

export const resolveElectronBinary = (reported: string): string => {
  if (fs.existsSync(reported)) {
    return reported;
  }
  const dir = path.dirname(reported);
  const plistName = readBundleExecutable(reported);
  const candidates = [
    reported,
    ...(plistName ? [path.join(dir, plistName)] : []),
    path.join(dir, 'Code'),
    path.join(dir, 'Electron'),
    path.join(dir, 'Code - Insiders'),
  ];
  const unique = [...new Set(candidates)];
  const found = unique.find((c) => fs.existsSync(c));
  if (!found) {
    throw new Error(`No VS Code binary found. Tried: ${unique.join(', ')}`);
  }
  return found;
};
