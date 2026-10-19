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
  fileEntry,
  labelProblems,
  shorten,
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

test('codeSpan: every control, format and separator char is replaced', () => {
  // Cc, bidi (incl. U+061C, U+206A-206F), zero-width (U+200B, U+2060), soft
  // hyphen, BOM, Mongolian vowel separator, tags, line/paragraph separators.
  const sneaky = [
    0x00, 0x1f, 0x7f, 0x85, 0x9f, 0xad, 0x061c, 0x180e, 0x200b, 0x200e, 0x202e, 0x2028, 0x2029,
    0x2060, 0x2066, 0x206a, 0x206f, 0xfeff, 0xfff9, 0xe0001, 0xe0041, 0xe007f,
  ];
  for (const cp of sneaky) {
    const ch = String.fromCodePoint(cp);
    assert.equal(codeSpan(`a${ch}b`), '`a?b`', `U+${cp.toString(16)}`);
  }
  // Ordinary non-ASCII names are kept as-is.
  assert.equal(codeSpan('src/é/中文/😀.ts'), '`src/é/中文/😀.ts`');
});

test('codeSpan: half an emoji left by shorten is replaced', () => {
  const cut = shorten(`${'😀'.repeat(10)}/f.ts`, 10); // cuts through a surrogate pair
  assert.ok(/\p{Cs}/u.test(cut));
  assert.ok(!/\p{Cs}/u.test(codeSpan(cut)));
});

test('shorten keeps both ends and the exact length', () => {
  assert.equal(shorten('abc', 5), 'abc');
  const long = `${'a'.repeat(500)}/file.ts`;
  const cut = shorten(long, 300);
  assert.equal(cut.length, 300);
  assert.ok(cut.startsWith('aaa') && cut.endsWith('/file.ts') && cut.includes('…'));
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
  const glob = 'packages/e2e/web-adapter/specs/**';
  assert.ok(matches(glob, 'packages/e2e/web-adapter/specs/a.e2e.ts'));
  assert.ok(matches(glob, 'packages/e2e/web-adapter/specs/deep/nested/b.e2e.ts'));
  assert.ok(!matches(glob, 'packages/e2e/web-adapter/specs'));
});

test('a/**/b matches zero folders in between', () => {
  assert.ok(matches('a/**/b.ts', 'a/b.ts'));
  assert.ok(matches('a/**/b.ts', 'a/x/y/b.ts'));
  assert.ok(!matches('a/**/b.ts', 'a/xb.ts'));
});

test('dotfiles and dot folders match a wildcard', () => {
  assert.ok(matches('a/**', 'a/.forceignore'));
  assert.ok(matches('a/**', 'a/.hidden/x.ts'));
  assert.ok(matches('a/*.json', 'a/.eslintrc.json'));
  // A literal dot segment still needs the dot.
  assert.ok(matches('.github/**', '.github/x.yml'));
  assert.ok(!matches('.github/**', 'github/x.yml'));
  assert.ok(!matches('github/**', '.github/x.yml'));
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
  'packages/core-sdk/src/index.ts': [
    'packages/core-sdk/src/index.ts',
    'packages/core-sdk/src/sdk/index.ts',
  ],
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
  'packages/visualizer-vscode-ext/src/extension.ts': [
    'packages/visualizer-vscode-ext/src/extension.ts',
    'packages/visualizer-vscode-ext/src/activation/extension.ts',
  ],
  'packages/visualizer-vscode-ext/src/activation/registerCommands.ts': [
    'packages/visualizer-vscode-ext/src/activation/registerCommands.ts',
    'packages/visualizer-vscode-ext/src/activation/registerListeners.ts',
  ],
  'packages/framework/src/index.ts': [
    'packages/framework/src/index.ts',
    'packages/framework/src/core/index.ts',
  ],
  'packages/visualizer-web-adapter/src/index.ts': [
    'packages/visualizer-web-adapter/src/index.ts',
    'packages/visualizer-web-adapter/src/types/index.ts',
  ],
  'packages/visualizer-web-adapter/src/types/**': [
    'packages/visualizer-web-adapter/src/types/HttpAsset.ts',
    'packages/visualizer-web-adapter/types/HttpAsset.ts',
  ],
  'packages/visualizer-web-adapter/src/WebVisualizationEngine.ts': [
    'packages/visualizer-web-adapter/src/WebVisualizationEngine.ts',
    'packages/visualizer-web-adapter/src/__tests__/WebVisualizationEngine.ts',
  ],
  'packages/e2e/web-adapter/specs/**': [
    'packages/e2e/web-adapter/specs/bundle-roundtrip.e2e.ts',
    'packages/e2e/web-adapter/README.md',
  ],
  'packages/e2e/web-adapter/helpers/**': [
    'packages/e2e/web-adapter/helpers/parent.html',
    'packages/e2e/web-adapter/helpers.ts',
  ],
  'packages/e2e/vscode/specs/**': [
    'packages/e2e/vscode/specs/render.e2e.ts',
    'packages/e2e/vscode/playwright.config.ts',
  ],
  'packages/e2e/vscode/helpers/**': [
    'packages/e2e/vscode/helpers/launch.ts',
    'packages/e2e/vscode/README.md',
  ],
  'packages/e2e/vscode/setup/**': [
    'packages/e2e/vscode/setup/provision.setup.ts',
    'packages/e2e/vscodeX/setup/a.ts',
  ],
  'packages/e2e/vscode/unit/**': [
    'packages/e2e/vscode/unit/cache.unit.ts',
    'packages/e2e/vscode/playwright.unit.config.ts',
  ],
  'packages/e2e/vscode/probe-ext/*.cjs': [
    'packages/e2e/vscode/probe-ext/extension.cjs',
    'packages/e2e/vscode/probe-ext/package.json',
  ],
  'packages/e2e/shared/**': [
    'packages/e2e/shared/plugin-cases.ts',
    'packages/e2e/sharedX/plugin-cases.ts',
  ],
  'packages/e2e/test-data/**': [
    'packages/e2e/test-data/metadata/force-app/main/default/flows/A.flow-meta.xml',
    'packages/e2e/test-dataX/a.xml',
  ],
  '.github/labels.mjs': ['.github/labels.mjs', '.github/labels.json'],
  '.github/scripts/__tests__/**': [
    '.github/scripts/__tests__/label-pr.test.mjs',
    '.github/scripts/label-pr.mjs',
  ],
};

test('covers every pattern in labels.mjs', () => {
  const configured = labels.flatMap((l) => l.paths ?? []);
  assert.deepEqual([...configured].sort(), Object.keys(CASES).sort());
});

test('labelProblems: our labels fit GitHub limits', () => {
  assert.deepEqual(labelProblems(), []);
});

test('labelProblems: flags a long name, a long description and a bad color', () => {
  const ok = { name: 'n'.repeat(50), color: 'AbC123', description: 'd'.repeat(100) };
  assert.deepEqual(labelProblems([ok, { name: 'x', color: 'fff' }]), [
    'x: color must be 6-digit hex',
  ]);
  const bad = { name: 'n'.repeat(51), color: '#abc123', description: 'd'.repeat(101) };
  assert.equal(labelProblems([bad]).length, 3);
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
const SPEC = 'packages/e2e/web-adapter/specs/bundle-roundtrip.e2e.ts';

// PR-files API shape: an added/modified file, and a rename.
const file = (filename) => ({ filename });
const rename = (from, to) => ({ filename: to, previous_filename: from });
const byName = (result) =>
  Object.fromEntries(result.map((m) => [m.label.name, m.files.map((f) => f.filename)]));

test('classify: no match, one label, both labels', () => {
  assert.deepEqual(byName(classify([file('README.md')])), { [CONTRACT]: [], [E2E]: [] });
  assert.deepEqual(byName(classify([file(ENGINE), file('README.md')])), {
    [CONTRACT]: [ENGINE],
    [E2E]: [],
  });
  assert.deepEqual(byName(classify([file(ENGINE), file(SPEC)])), {
    [CONTRACT]: [ENGINE],
    [E2E]: [SPEC],
  });
});

test('classify: manifests, configs, workflows and scripts carry no label', () => {
  const quiet = [
    'package.json',
    'eslint.config.js',
    'packages/visualizer-vscode-ext/package.json',
    'packages/e2e/package.json',
    'packages/e2e/tsconfig.json',
    'packages/e2e/web-adapter/playwright.config.ts',
    '.github/workflows/webE2E.yml',
    '.github/workflows/vscodeE2E.yml',
    '.github/workflows/prLabeler.yml',
    '.github/scripts/label-pr.mjs',
  ];
  assert.deepEqual(byName(classify(quiet.map(file))), { [CONTRACT]: [], [E2E]: [] });
});

test('classify skips labels without paths', () => {
  const defs = [{ name: 'manual', description: 'm' }, ...labels];
  assert.ok(!classify([file(ENGINE)], defs).some((m) => m.label.name === 'manual'));
});

const WATCHED = 'packages/core-sdk/src/sdk/contracts/IFoo.ts';
const UNWATCHED = 'packages/core-sdk/src/legacy/IFoo.ts';

test('classify: a rename matches on either path', () => {
  const out = rename(WATCHED, UNWATCHED);
  const into = rename(UNWATCHED, WATCHED);
  assert.deepEqual(byName(classify([out]))[CONTRACT], [UNWATCHED]);
  assert.deepEqual(byName(classify([into]))[CONTRACT], [WATCHED]);
  assert.deepEqual(byName(classify([rename('docs/a.md', 'docs/b.md')])), {
    [CONTRACT]: [],
    [E2E]: [],
  });
});

test('fileEntry: old → new for a rename, both paths escaped', () => {
  assert.equal(fileEntry({ filename: 'a.ts' }), '`a.ts`');
  assert.equal(fileEntry(rename('old/a.ts', 'new/a.ts')), '`old/a.ts` → `new/a.ts`');
  const evil = fileEntry(rename('x`[click](http://evil)\nnext', 'new/a.ts'));
  assert.equal(evil.match(/`/g).length, 4);
  assert.ok(!evil.includes('\n'));
});

test('renderComment shows a rename out of scope as old → new', () => {
  const body = renderComment(classify([rename(WATCHED, UNWATCHED)]), RUN_URL);
  assert.ok(body.includes(`- \`${WATCHED}\` → \`${UNWATCHED}\``));
});

const RUN_URL = 'https://github.com/o/r/actions/runs/1';
const files = (n) =>
  Array.from({ length: n }, (_, i) => file(`packages/visualizer-web-adapter/src/types/T${i}.ts`));

test('render: nothing matched gives null', () => {
  const none = classify([file('README.md')]);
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

// GitHub accepts paths up to 4096 bytes; the comment must still fit 65,536.
const COMMENT_LIMIT = 65_536;
const longPath = (i, dir = 'packages/visualizer-web-adapter/src/types') =>
  `${dir}/${String(i).padStart(4, '0')}${'x'.repeat(4096 - dir.length - 8)}.ts`;
const bytes = (s) => Buffer.byteLength(s);

test('renderComment fits GitHub limit with max-length paths and renames', () => {
  const changed = Array.from({ length: 40 }, (_, i) => ({
    filename: longPath(i),
    previous_filename: longPath(i, 'packages/e2e/web-adapter/specs'),
  }));
  const m = classify(changed);
  assert.ok(
    m.every((x) => x.files.length === 40),
    'both labels hit'
  );
  const body = renderComment(m, RUN_URL);
  assert.ok(bytes(body) <= COMMENT_LIMIT, `${bytes(body)} bytes`);
  assert.equal(body.match(/^- `/gm).length, 30, '15 per label');
  assert.equal(body.match(/more — \[full list\]/g).length, 2);
});

test('renderComment fits GitHub limit with many labels and multi-byte paths', () => {
  const defs = Array.from({ length: 40 }, (_, i) => ({
    name: `l${i}`,
    color: '000000',
    description: 'd'.repeat(100),
    paths: ['**'],
  }));
  const wide = Array.from({ length: 20 }, (_, i) => file(`${i}/${'é'.repeat(2040)}`));
  const body = renderComment(classify(wide, defs), RUN_URL);
  assert.ok(bytes(body) <= COMMENT_LIMIT, `${bytes(body)} bytes`);
  for (const d of defs) assert.ok(body.includes(`**\`${d.name}\`**`), `${d.name} heading kept`);
});

test('renderSummary fits the 1 MiB summary limit and says what it left out', () => {
  const many = Array.from({ length: 3000 }, (_, i) => file(longPath(i)));
  const body = renderSummary(classify(many));
  assert.ok(bytes(body) <= 1024 * 1024, `${bytes(body)} bytes`);
  assert.match(body, /- …and \d+ more — over the summary size limit/);
});

test('renderComment notes a partial file list', () => {
  const body = renderComment(classify(files(1)), RUN_URL, { partial: true });
  assert.match(body, /first 3000 changed files/);
  assert.ok(!renderComment(classify(files(1)), RUN_URL).includes('first 3000'));
});

test('renderComment: a partial list is noted even when nothing matched', () => {
  const none = classify([file('README.md')]);
  assert.equal(renderComment(none, RUN_URL), null);
  const body = renderComment(none, RUN_URL, { partial: true });
  assert.ok(body.startsWith('<!-- e2e-contract-labeler -->'));
  assert.match(body, /labels are only added, never removed/);
});

test('renderComment: labels that fit show every file, no "more" line', () => {
  // 320 labels, one file each: everything fits, but holding back a "more" line
  // for every label up front would leave room for only some files.
  const defs = Array.from({ length: 320 }, (_, i) => ({
    name: `l${i}`,
    color: '000000',
    description: 'd'.repeat(100),
    paths: [`d${i}/**`],
  }));
  const body = renderComment(
    classify(
      defs.map((_, i) => file(`d${i}/${'f'.repeat(50)}.ts`)),
      defs
    ),
    RUN_URL
  );
  assert.ok(bytes(body) <= COMMENT_LIMIT, `${bytes(body)} bytes`);
  assert.equal(body.match(/^- `/gm).length, 320);
  assert.ok(!body.includes('more —'));
});

test('renderComment: under pressure, every label keeps its heading and a "more" line', () => {
  const defs = Array.from({ length: 60 }, (_, i) => ({
    name: `l${i}`,
    color: '000000',
    description: 'd'.repeat(100),
    paths: [`dir${i}/**`],
  }));
  const changed = defs.flatMap((_, i) =>
    Array.from({ length: 15 }, (_, k) => file(`dir${i}/${'p'.repeat(250)}${k}.ts`))
  );
  const body = renderComment(classify(changed, defs), RUN_URL);
  assert.ok(bytes(body) <= COMMENT_LIMIT, `${bytes(body)} bytes`);
  for (const d of defs) assert.ok(body.includes(`**\`${d.name}\`**`), `${d.name} heading kept`);
  const shown = body.match(/^- `/gm).length;
  const more = [...body.matchAll(/^- …and (\d+) more/gm)].reduce((n, m) => n + Number(m[1]), 0);
  assert.equal(shown + more, 900, 'every file is either shown or counted');
});

const contract = labels.find((l) => l.name === CONTRACT);
const e2e = labels.find((l) => l.name === E2E);
const hitContract = classify([file(ENGINE)]);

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

test('planLabels: nothing is removed when the file list is partial', () => {
  const plan = planLabels(classify([file('README.md')]), [], [{ name: contract.name }], {
    removeUnmatched: false,
  });
  assert.deepEqual(plan.remove, []);
});

test('planLabels: label names compare case-insensitively', () => {
  const repoLabels = [{ ...contract, name: 'Contract:Consumer-Shapes-Changed' }];
  const plan = planLabels(hitContract, repoLabels, [{ name: 'Contract:Consumer-Shapes-Changed' }]);
  assert.deepEqual(plan.create, []);
  assert.deepEqual(plan.add, []);
  const off = planLabels(classify([file('README.md')]), repoLabels, [
    { name: 'E2E:Tests-Changed' },
  ]);
  assert.deepEqual(off.remove, ['E2E:Tests-Changed'], "removed under the PR's own spelling");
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

test('fetchWithRetry: every attempt gets a timeout signal', async () => {
  const signals = [];
  const replies = [res(503), res(200)];
  await fetchWithRetry(
    async (_url, init) => (signals.push(init.signal), replies.shift()),
    'u',
    { method: 'GET' },
    noSleep
  );
  assert.equal(signals.length, 2);
  assert.ok(signals.every((s) => s instanceof AbortSignal));
  assert.notEqual(signals[0], signals[1], 'fresh timeout per attempt');
});

test('fetchWithRetry: a GET that times out is retried; a POST is not', async () => {
  const timeout = () =>
    new DOMException('The operation was aborted due to timeout', 'TimeoutError');
  let calls = 0;
  const flaky = async () => {
    if (calls++ === 0) throw timeout();
    return res(200);
  };
  assert.equal((await fetchWithRetry(flaky, 'u', { method: 'GET' }, noSleep)).status, 200);
  assert.equal(calls, 2);

  calls = 0;
  await assert.rejects(fetchWithRetry(flaky, 'u', { method: 'POST' }, noSleep), /timeout/);
  assert.equal(calls, 1);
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
