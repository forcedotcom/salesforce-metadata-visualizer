/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { resolveElectronBinary } from '../helpers/binary.js';

const plistFor = (executable: string): string =>
  `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
\t<key>CFBundleName</key>
\t<string>Visual Studio Code</string>
\t<key>CFBundleExecutable</key>
\t<string>${executable}</string>
</dict>
</plist>
`;

let root: string;
let macOsDir: string;

test.beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-e2e-binary-'));
  macOsDir = path.join(root, 'Visual Studio Code.app', 'Contents', 'MacOS');
  fs.mkdirSync(macOsDir, { recursive: true });
});

test.afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

const touch = (name: string): string => {
  const file = path.join(macOsDir, name);
  fs.writeFileSync(file, '');
  return file;
};

const writePlist = (content: string): void => {
  fs.writeFileSync(path.join(macOsDir, '..', 'Info.plist'), content);
};

test('stable legacy: only MacOS/Electron exists', () => {
  const electron = touch('Electron');
  expect(resolveElectronBinary(electron)).toBe(electron);
});

test('stable current: MacOS/Code found when reported Electron is missing', () => {
  const code = touch('Code');
  writePlist(plistFor('Code'));
  expect(resolveElectronBinary(path.join(macOsDir, 'Electron'))).toBe(code);
});

test('current Insiders: MacOS/Code - Insiders found via plist', () => {
  const insiders = touch('Code - Insiders');
  writePlist(plistFor('Code - Insiders'));
  expect(resolveElectronBinary(path.join(macOsDir, 'Electron'))).toBe(insiders);
});

test('Insiders with a garbled plist is found by name fallback', () => {
  const insiders = touch('Code - Insiders');
  writePlist('not a plist <key>CFBundleExecutable</key>');
  expect(resolveElectronBinary(path.join(macOsDir, 'Electron'))).toBe(insiders);
});

test('Insiders with no plist is found by name fallback', () => {
  const insiders = touch('Code - Insiders');
  expect(resolveElectronBinary(path.join(macOsDir, 'Electron'))).toBe(insiders);
});

test('plist executable outside the candidate list is found via the plist', () => {
  const foo = touch('Foo');
  writePlist(plistFor('Foo'));
  expect(resolveElectronBinary(path.join(macOsDir, 'Electron'))).toBe(foo);
});

test('nothing exists: throws with the tried list', () => {
  writePlist(plistFor('Foo'));
  const reported = path.join(macOsDir, 'Electron');
  expect(() => resolveElectronBinary(reported)).toThrow(/^No VS Code binary found\. Tried: /);
  expect(() => resolveElectronBinary(reported)).toThrow(
    new RegExp(
      [reported, 'Foo', 'Code', 'Code - Insiders']
        .map((p) => (p === reported ? p : path.join(macOsDir, p)))
        .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('[\\s\\S]*')
    )
  );
});

test('reported path exists: returned as is (Linux/Windows style)', () => {
  const reported = path.join(root, 'code');
  fs.writeFileSync(reported, '');
  expect(resolveElectronBinary(reported)).toBe(reported);
});
