/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

// Unit tests for label-pr.mjs. Run with `npm run test:scripts` (node:test, no jest).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { labels } from '../../labels.mjs';
import {
  classify,
  codeSpan,
  findSticky,
  logSafe,
  matchesPath,
  fetchWithRetry,
  planLabels,
  retryDelay,
  renderComment,
  renderSummary,
} from '../label-pr.mjs';

const matches = (glob, file) => matchesPath(file, glob);

test('codeSpan: a file name cannot break out of the code span', () => {
  assert.equal(codeSpan('src/index.ts'), '`src/index.ts`');
  const evil = 'specs/x`@org/team [click](http://evil)\nnext';
  const span = codeSpan(evil);
  assert.equal(span, '`specs/x?@org/team [click](http://evil)?next`');
  assert.equal(span.match(/`/g).length, 2);
});

test('findSticky: only the bot comment with the marker counts', () => {
  const marker = '<!-- e2e-contract-labeler -->';
  const spoof = { id: 1, user: { login: 'someone' }, body: marker };
  const plain = { id: 2, user: { login: 'github-actions[bot]' }, body: 'hi' };
  const ours = { id: 3, user: { login: 'github-actions[bot]' }, body: `${marker}\nx` };
  assert.equal(findSticky([spoof, plain]), undefined);
  assert.equal(findSticky([spoof, plain, ours]), ours);
});

test('* stays inside one folder', () => {
  assert.ok(matches('packages/*/package.json', 'packages/core-sdk/package.json'));
  assert.ok(!matches('packages/*/package.json', 'packages/core-sdk/sub/package.json'));
});

test('** crosses any depth', () => {
  const glob = 'packages/e2e/playwright/specs/**';
  assert.ok(matches(glob, 'packages/e2e/playwright/specs/a.e2e.ts'));
  assert.ok(matches(glob, 'packages/e2e/playwright/specs/deep/nested/b.e2e.ts'));
  assert.ok(!matches(glob, 'packages/e2e/playwright/specs'));
});

test('a/**/b matches zero folders in between', () => {
  assert.ok(matches('a/**/b.ts', 'a/b.ts'));
  assert.ok(matches('a/**/b.ts', 'a/x/y/b.ts'));
  assert.ok(!matches('a/**/b.ts', 'a/xb.ts'));
});

test('regex specials in a glob are literal', () => {
  const glob = 'packages/visualizer-web-adapter/src/WebVisualizationEngine.ts';
  assert.ok(matches(glob, glob));
  assert.ok(!matches(glob, 'packages/visualizer-web-adapter/src/WebVisualizationEngineXts'));
  assert.ok(!matches(glob, `${glob}.bak`));
});

// One file that should hit and one near-miss that should not, for every configured pattern.
// A new pattern in labels.mjs without a row here fails the "covers every pattern" test.
const CASES = {
  'packages/core-sdk/src/sdk/contracts/**': [
    'packages/core-sdk/src/sdk/contracts/core/IVisualizationPlugin.ts',
    'packages/core-sdk/src/sdk/contractsX/a.ts',
  ],
  'packages/core-sdk/src/sdk/webviewMessageTypes.ts': [
    'packages/core-sdk/src/sdk/webviewMessageTypes.ts',
    'packages/core-sdk/src/sdk/utils/webviewMessageTypes.ts',
  ],
  'packages/core-sdk/src/sdk/utils/HostCommunicationUtils.ts': [
    'packages/core-sdk/src/sdk/utils/HostCommunicationUtils.ts',
    'packages/core-sdk/src/sdk/utils/HostCommunicationUtils.test.ts',
  ],
  'packages/visualizer-web-adapter/src/types/**': [
    'packages/visualizer-web-adapter/src/types/HttpAsset.ts',
    'packages/visualizer-web-adapter/types/HttpAsset.ts',
  ],
  'packages/visualizer-web-adapter/src/WebVisualizationEngine.ts': [
    'packages/visualizer-web-adapter/src/WebVisualizationEngine.ts',
    'packages/visualizer-web-adapter/src/__tests__/WebVisualizationEngine.ts',
  ],
  'packages/visualizer-vscode-ext/package.json': [
    'packages/visualizer-vscode-ext/package.json',
    'packages/visualizer-web-adapter/package.json',
  ],
  'packages/e2e/playwright/specs/**': [
    'packages/e2e/playwright/specs/bundle-roundtrip.e2e.ts',
    'packages/e2e/playwright/README.md',
  ],
  'packages/e2e/playwright/helpers/**': [
    'packages/e2e/playwright/helpers/parent.html',
    'packages/e2e/playwright/helpers.ts',
  ],
  'packages/e2e/playwright/playwright.config.ts': [
    'packages/e2e/playwright/playwright.config.ts',
    'playwright.config.ts',
  ],
};

test('covers every pattern in labels.mjs', () => {
  const configured = labels.flatMap((l) => l.paths ?? []);
  assert.deepEqual([...configured].sort(), Object.keys(CASES).sort());
});

for (const [glob, [hit, miss]] of Object.entries(CASES)) {
  test(`pattern ${glob}`, () => {
    assert.ok(matches(glob, hit), `${glob} should match ${hit}`);
    assert.ok(!matches(glob, miss), `${glob} should not match ${miss}`);
  });
}

const CONTRACT = 'contract:consumer-shapes-changed';
const E2E = 'e2e:tests-changed';
const ENGINE = 'packages/visualizer-web-adapter/src/WebVisualizationEngine.ts';
const SPEC = 'packages/e2e/playwright/specs/bundle-roundtrip.e2e.ts';

const byName = (result) => Object.fromEntries(result.map((m) => [m.label.name, m.files]));

test('classify: no match, one label, both labels', () => {
  assert.deepEqual(byName(classify(['README.md'])), { [CONTRACT]: [], [E2E]: [] });
  assert.deepEqual(byName(classify([ENGINE, 'README.md'])), { [CONTRACT]: [ENGINE], [E2E]: [] });
  assert.deepEqual(byName(classify([ENGINE, SPEC])), { [CONTRACT]: [ENGINE], [E2E]: [SPEC] });
});

test('classify skips labels without paths', () => {
  const defs = [{ name: 'manual', description: 'm' }, ...labels];
  assert.ok(!classify([ENGINE], defs).some((m) => m.label.name === 'manual'));
});

const RUN_URL = 'https://github.com/o/r/actions/runs/1';
const files = (n) =>
  Array.from({ length: n }, (_, i) => `packages/visualizer-web-adapter/src/types/T${i}.ts`);

test('render: nothing matched gives null', () => {
  const none = classify(['README.md']);
  assert.equal(renderComment(none, RUN_URL), null);
  assert.equal(renderSummary(none), null);
});

test('renderComment lists 15 files per label, then links the rest', () => {
  const body = renderComment(classify(files(18)), RUN_URL);
  assert.ok(body.startsWith('<!-- e2e-contract-labeler -->'));
  assert.equal(body.match(/^- `/gm).length, 15);
  assert.ok(body.includes(`- …and 3 more — [full list](${RUN_URL})`));
  assert.ok(!body.includes(E2E), 'unmatched label is left out');
});

test('renderComment at exactly 15 files has no overflow line', () => {
  const body = renderComment(classify(files(15)), RUN_URL);
  assert.equal(body.match(/^- `/gm).length, 15);
  assert.ok(!body.includes('more —'));
});

test('renderSummary lists every file and no marker', () => {
  const body = renderSummary(classify(files(18)));
  assert.equal(body.match(/^- `/gm).length, 18);
  assert.ok(!body.includes('<!--'));
  assert.ok(!body.includes('more —'));
});

const contract = labels.find((l) => l.name === CONTRACT);
const e2e = labels.find((l) => l.name === E2E);
const hitContract = classify([ENGINE]);

test('planLabels: creates a missing label, adds it, removes the unmatched one', () => {
  const plan = planLabels(hitContract, [], [{ name: e2e.name }, { name: 'bug' }]);
  assert.deepEqual(plan.create, [contract]);
  assert.deepEqual(plan.update, []);
  assert.deepEqual(plan.add, [CONTRACT]);
  assert.deepEqual(plan.remove, [E2E]); // 'bug' is not ours, left alone
});

test('planLabels: nothing to do when repo and PR already match', () => {
  const repoLabels = labels.map((l) => ({ ...l, color: l.color.toUpperCase() }));
  const plan = planLabels(hitContract, repoLabels, [{ name: contract.name }]);
  assert.deepEqual(plan, { create: [], update: [], add: [], remove: [] });
});

test('planLabels: updates a label whose color or description drifted', () => {
  const repoLabels = [{ name: contract.name, color: '000000', description: contract.description }];
  assert.deepEqual(planLabels(hitContract, repoLabels, []).update, [contract]);
});

const headers = (h = {}) => new Headers(h);

test('retryDelay: transient statuses back off, others are not retried', () => {
  assert.equal(retryDelay(502, headers(), 0), 1000);
  assert.equal(retryDelay(500, headers(), 2), 4000);
  assert.equal(retryDelay(429, headers({ 'retry-after': '3' }), 0), 3000);
  for (const status of [400, 401, 403, 404, 422]) {
    assert.equal(retryDelay(status, headers(), 0), null, `${status} is not transient`);
  }
});

test('retryDelay: a rate-limit 403 waits for the reset, unless that is too long', () => {
  const now = 1_000_000_000_000;
  const limited = (resetIn) =>
    headers({ 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(now / 1000 + resetIn) });
  assert.equal(retryDelay(403, limited(5), 0, { now }), 5000);
  assert.equal(retryDelay(403, limited(3600), 0, { now }), null);
  assert.equal(retryDelay(403, headers({ 'retry-after': '2' }), 0), 2000);
});

const res = (status, h) => new Response(status === 204 ? null : '{}', { status, headers: h });
const noSleep = { sleep: async () => {} };

test('fetchWithRetry: retries a 503 and a network error, then succeeds', async () => {
  const replies = [res(503), new TypeError('fetch failed'), res(200)];
  let calls = 0;
  const fetchFn = async () => {
    const next = replies[calls++];
    if (next instanceof Error) throw next;
    return next;
  };
  assert.equal((await fetchWithRetry(fetchFn, 'u', {}, noSleep)).status, 200);
  assert.equal(calls, 3);
});

test('fetchWithRetry: a 422 is returned at once, no retry', async () => {
  let calls = 0;
  const out = await fetchWithRetry(async () => (calls++, res(422)), 'u', {}, noSleep);
  assert.equal(out.status, 422);
  assert.equal(calls, 1);
});

test('fetchWithRetry: gives up after 4 attempts and returns the last response', async () => {
  let calls = 0;
  const out = await fetchWithRetry(async () => (calls++, res(500)), 'u', {}, noSleep);
  assert.equal(out.status, 500);
  assert.equal(calls, 4);
});

test('fetchWithRetry: a network error on the last attempt is thrown', async () => {
  const fetchFn = async () => {
    throw new TypeError('fetch failed');
  };
  await assert.rejects(fetchWithRetry(fetchFn, 'u', {}, noSleep), /fetch failed/);
});

test('retryDelay: a POST is retried on rate limits only, not on 5xx', () => {
  const unsafe = { unsafe: true };
  assert.equal(retryDelay(502, headers(), 0, unsafe), null);
  assert.equal(retryDelay(429, headers(), 0, unsafe), 1000);
  assert.equal(retryDelay(403, headers({ 'retry-after': '2' }), 0, unsafe), 2000);
});

test('fetchWithRetry: a POST that hits a 502 or a network error is not repeated', async () => {
  let calls = 0;
  const out = await fetchWithRetry(
    async () => (calls++, res(502)),
    'u',
    { method: 'POST' },
    noSleep
  );
  assert.equal(out.status, 502);
  assert.equal(calls, 1);
  calls = 0;
  const drop = async () => {
    calls++;
    throw new TypeError('socket hang up');
  };
  await assert.rejects(fetchWithRetry(drop, 'u', { method: 'POST' }, noSleep), /hang up/);
  assert.equal(calls, 1);
});

test('logSafe: a file name cannot start a workflow command line', () => {
  const evil = 'a.ts\n::stop-commands::x\r\n::error::pwned';
  const line = `  ${logSafe(evil)}`;
  assert.ok(!/[\r\n]/.test(line), 'no raw line breaks');
  assert.ok(!line.trimStart().startsWith('::'));
  assert.equal(JSON.parse(logSafe(evil)), evil, 'still readable / reversible');
});
