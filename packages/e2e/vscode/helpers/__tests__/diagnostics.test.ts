/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * The gate's failure evidence, with a fake tracer and window. Tracing must stay on
 * through teardown, and a teardown failure after a passing body must still attach both.
 */
import { expect, test } from '@playwright/test';
import { withDiagnostics, type DiagnosticsTestInfo } from '../diagnostics.js';

interface Recorder {
  events: string[];
  attached: { name: string; path?: string; body?: Buffer }[];
  source: Parameters<typeof withDiagnostics>[0];
  testInfo: DiagnosticsTestInfo;
}

const SHOT = Buffer.from('pre-reset');

const record = (status: 'passed' | 'failed' = 'passed'): Recorder => {
  const events: string[] = [];
  const attached: Recorder['attached'] = [];
  return {
    events,
    attached,
    source: {
      tracing: {
        start: async () => {
          events.push('trace:start');
        },
        stop: async (options) => {
          events.push(options?.path ? `trace:stop ${options.path}` : 'trace:stop');
        },
      },
      screenshot: async () => {
        events.push('screenshot');
        return SHOT;
      },
    },
    testInfo: {
      status,
      expectedStatus: 'passed',
      outputPath: (...parts: string[]) => `/out/${parts.join('/')}`,
      attach: async (name, options) => {
        attached.push({ name, path: options?.path, body: options?.body as Buffer | undefined });
      },
    },
  };
};

test('a passing body whose gate fails attaches a pre-reset trace and shot', async () => {
  const r = record();
  const run = withDiagnostics(
    r.source,
    r.testInfo,
    async () => {
      r.events.push('body');
    },
    async (bodyFailed) => {
      r.events.push(`reset bodyFailed=${String(bodyFailed)}`);
      throw new Error('unexpected webview error');
    }
  );
  await expect(run).rejects.toThrow('unexpected webview error');
  expect(r.events).toEqual([
    'trace:start',
    'body',
    'screenshot',
    'reset bodyFailed=false',
    'trace:stop /out/trace.zip',
  ]);
  expect(r.attached).toEqual([
    { name: 'trace', path: '/out/trace.zip', body: undefined },
    { name: 'window', path: undefined, body: SHOT },
  ]);
});

test('a failed body attaches both and tells teardown to skip the pass-only checks', async () => {
  const r = record('failed');
  let seen: boolean | undefined;
  await withDiagnostics(
    r.source,
    r.testInfo,
    async () => {},
    async (bodyFailed) => {
      seen = bodyFailed;
    }
  );
  expect(seen).toBe(true);
  expect(r.attached.map((a) => a.name)).toEqual(['trace', 'window']);
});

test('a pass drops the trace and attaches nothing', async () => {
  const r = record();
  await withDiagnostics(
    r.source,
    r.testInfo,
    async () => {},
    async () => {}
  );
  expect(r.events.at(-1)).toBe('trace:stop');
  expect(r.attached).toEqual([]);
});

test('a broken tracer does not hide the teardown error', async () => {
  const r = record();
  r.source.tracing.stop = async () => {
    throw new Error('tracing gone');
  };
  const run = withDiagnostics(
    r.source,
    r.testInfo,
    async () => {},
    async () => {
      throw new Error('leaked tab');
    }
  );
  await expect(run).rejects.toThrow('leaked tab');
});
