/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { test, expect } from '@playwright/test';
import { vscodeEnv } from '../helpers/provision.js';

const SAVED = { ...process.env };

test.beforeEach(() => {
  Object.assign(process.env, {
    GITHUB_TOKEN: 'gh-secret',
    NPM_TOKEN: 'npm-secret',
    E2E_VSIX: '/tmp/x.vsix',
    E2E_KEEP_SESSION: '1',
    ELECTRON_RUN_AS_NODE: '1',
    LC_ALL: 'C',
    XDG_CONFIG_HOME: '/xdg',
    https_proxy: 'http://proxy:8080',
  });
});

test.afterEach(() => {
  for (const key of Object.keys(process.env)) {
    delete process.env[key];
  }
  Object.assign(process.env, SAVED);
});

test.describe('vscodeEnv', () => {
  test('drops secrets and e2e controls, keeps what VS Code needs', () => {
    const env = vscodeEnv({ E2E_PROBE_DIR: '/probe' });

    expect(env).not.toHaveProperty('GITHUB_TOKEN');
    expect(env).not.toHaveProperty('NPM_TOKEN');
    expect(env).not.toHaveProperty('E2E_VSIX');
    expect(env).not.toHaveProperty('E2E_KEEP_SESSION');
    expect(env).not.toHaveProperty('ELECTRON_RUN_AS_NODE');
    expect(env.LC_ALL).toBe('C');
    expect(env.XDG_CONFIG_HOME).toBe('/xdg');
    const proxyKey = Object.keys(env).find((key) => key.toUpperCase() === 'HTTPS_PROXY');
    expect(proxyKey).toBeDefined();
    expect(env[proxyKey as string]).toBe('http://proxy:8080');
    expect(env.PATH).toBe(process.env.PATH);
    expect(env.E2E_PROBE_DIR).toBe('/probe');
  });

  test('extra overrides an allowlisted key', () => {
    const env = vscodeEnv({ LC_ALL: 'en_US.UTF-8' });

    expect(env.LC_ALL).toBe('en_US.UTF-8');
  });
});
