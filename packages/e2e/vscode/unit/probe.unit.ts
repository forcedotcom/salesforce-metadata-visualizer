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
import { Probe } from '../helpers/probe.js';

let dir: string;

test.beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-e2e-probe-'));
  fs.mkdirSync(path.join(dir, 'req'));
  fs.mkdirSync(path.join(dir, 'res'));
});

test.afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

test.describe('Probe timeout', () => {
  test('no responder: rejects and removes its request', async () => {
    await expect(new Probe(dir).ping(300)).rejects.toThrow(/no reply in 300ms/);

    expect(fs.readdirSync(path.join(dir, 'req'))).toEqual([]);
  });

  test('a probe that wakes up later never sees the timed-out request', async () => {
    const probe = new Probe(dir);
    const reqDir = path.join(dir, 'req');
    const first = probe.ping(300);
    const firstRejected = expect(first).rejects.toThrow(/no reply in 300ms/);
    // Read the id of the pending request, so we can tell it from a later one.
    let pending = fs.readdirSync(reqDir);
    for (let i = 0; i < 100 && pending.length === 0; i++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
      pending = fs.readdirSync(reqDir);
    }
    expect(pending).toHaveLength(1);
    await firstRejected;

    // The probe wakes up now. It answers every request it finds, and records the names.
    const seen: string[] = [];
    const responder = setInterval(() => {
      for (const name of fs.readdirSync(reqDir)) {
        seen.push(name);
        fs.writeFileSync(
          path.join(dir, 'res', name),
          JSON.stringify({ ok: true, value: { ok: true } })
        );
        fs.rmSync(path.join(reqDir, name), { force: true });
      }
    }, 10);
    try {
      await expect(probe.ping(2_000)).resolves.toEqual({ ok: true });
    } finally {
      clearInterval(responder);
    }

    // Only the fresh request reached the probe. The timed-out one is gone.
    expect(seen).toHaveLength(1);
    expect(seen).not.toContain(pending[0]);
  });
});
