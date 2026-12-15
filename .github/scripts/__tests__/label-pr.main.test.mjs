/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

// End-to-end tests for label-pr.mjs main(), against a fake GitHub REST API.
// Run with `npm run test:scripts` (node:test, no jest).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { labels } from '../../labels.mjs';
import { main } from '../label-pr.mjs';

const MARKER = '<!-- e2e-contract-labeler -->';
const BOT = { login: 'github-actions[bot]' };
const PR = '/repos/o/r/issues/7';
const DEFAULT_COLOR = 'ededed'; // what GitHub gives a label created by adding it

/**
 * A fake GitHub with state for one PR (#7 in o/r). Writes change the state, so
 * a second run sees the first run's result. `fail` maps "METHOD /path" to a
 * `[status, body]` reply that replaces the normal one.
 *
 * Like the real API, calls overlap: each reply waits a macrotask, and a label
 * create waits longer than the rest. Adding a label the repo doesn't have
 * creates it with GitHub's default color, so an add that races ahead of its
 * create leaves the wrong color behind.
 */
function fakeGitHub({
  files = [],
  pr,
  changedFiles,
  repoLabels = [],
  prLabels = [],
  comments = [],
  fail = {},
} = {}) {
  const state = {
    repoLabels: structuredClone(repoLabels),
    prLabels: structuredClone(prLabels),
    comments: structuredClone(comments),
  };
  const calls = [];
  let nextId = 100;
  const reply = (status, body) =>
    body === undefined
      ? new Response(null, { status })
      : new Response(JSON.stringify(body), {
          status,
          headers: { 'content-type': 'application/json' },
        });
  const named = (list, name) => list.findIndex((l) => l.name.toLowerCase() === name.toLowerCase());

  async function fetchFn(url, init = {}) {
    const u = new URL(url);
    const method = init.method ?? 'GET';
    const p = u.pathname;
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method, path: p, page: Number(u.searchParams.get('page') ?? 1), body });
    const slow = method === 'POST' && p === '/repos/o/r/labels';
    await new Promise((resolve) => setTimeout(resolve, slow ? 20 : 0));
    if (fail[`${method} ${p}`]) return reply(...fail[`${method} ${p}`]);
    const page = (list) => {
      const n = Number(u.searchParams.get('page') ?? 1);
      return reply(200, list.slice((n - 1) * 100, n * 100));
    };
    const tail = decodeURIComponent(p.split('/').pop());

    if (method === 'GET' && p === '/repos/o/r/pulls/7/files') return page(files);
    if (method === 'GET' && p === '/repos/o/r/pulls/7')
      return reply(200, { ...pr, changed_files: changedFiles ?? files.length });
    if (method === 'GET' && p === '/repos/o/r/labels') return page(state.repoLabels);
    if (method === 'POST' && p === '/repos/o/r/labels') {
      if (named(state.repoLabels, body.name) >= 0)
        return reply(422, { errors: [{ code: 'already_exists' }] });
      state.repoLabels.push(body);
      return reply(201, body);
    }
    if (method === 'PATCH' && p.startsWith('/repos/o/r/labels/')) {
      const i = named(state.repoLabels, tail);
      if (i < 0) return reply(404, { message: 'Not Found' });
      state.repoLabels[i] = body;
      return reply(200, body);
    }
    if (method === 'GET' && p === `${PR}/labels`) return page(state.prLabels);
    if (method === 'POST' && p === `${PR}/labels`) {
      for (const name of body.labels) {
        if (named(state.repoLabels, name) < 0) {
          state.repoLabels.push({ name, color: DEFAULT_COLOR, description: '' });
        }
        if (named(state.prLabels, name) < 0) state.prLabels.push({ name });
      }
      return reply(200, state.prLabels);
    }
    if (method === 'DELETE' && p.startsWith(`${PR}/labels/`)) {
      const i = named(state.prLabels, tail);
      if (i < 0) return reply(404, { message: 'Label does not exist' });
      state.prLabels.splice(i, 1);
      return reply(200, state.prLabels);
    }
    if (method === 'GET' && p === `${PR}/comments`) return page(state.comments);
    if (method === 'POST' && p === `${PR}/comments`) {
      const comment = { id: nextId++, user: BOT, body: body.body };
      state.comments.push(comment);
      return reply(201, comment);
    }
    const comment = state.comments.findIndex((c) => String(c.id) === tail);
    if (method === 'PATCH' && p.startsWith('/repos/o/r/issues/comments/')) {
      if (comment < 0) return reply(404, { message: 'Not Found' });
      state.comments[comment].body = body.body;
      return reply(200, state.comments[comment]);
    }
    if (method === 'DELETE' && p.startsWith('/repos/o/r/issues/comments/')) {
      if (comment < 0) return reply(404, { message: 'Not Found' });
      state.comments.splice(comment, 1);
      return reply(204);
    }
    return reply(404, { message: `fake: no route for ${method} ${p}` });
  }

  /** The calls that change something. */
  const writes = () => calls.filter((c) => c.method !== 'GET');
  return { fetchFn, state, calls, writes, reset: () => calls.splice(0) };
}

/** Run main() once with a PR event; returns its exit code, log lines and summary. */
async function run(t, gh, { event = { pull_request: { number: 7 } }, env = {}, defs } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'label-pr-'));
  const eventPath = path.join(dir, 'event.json');
  const summaryPath = path.join(dir, 'summary.md');
  writeFileSync(eventPath, JSON.stringify(event));
  writeFileSync(summaryPath, '');
  const logs = [];
  t.mock.method(console, 'log', (line) => logs.push(String(line)));
  t.mock.method(console, 'error', (line) => logs.push(String(line)));
  const before = process.exitCode;
  try {
    await main({
      env: {
        GITHUB_TOKEN: 't',
        GITHUB_REPOSITORY: 'o/r',
        GITHUB_EVENT_PATH: eventPath,
        GITHUB_STEP_SUMMARY: summaryPath,
        GITHUB_SERVER_URL: 'https://github.com',
        GITHUB_RUN_ID: '1',
        ...env,
      },
      fetchFn: gh?.fetchFn ?? (() => assert.fail('no API call expected')),
      sleep: async () => {},
      ...(defs ? { defs } : {}),
    });
    return { exitCode: process.exitCode ?? 0, logs, summary: readFileSync(summaryPath, 'utf8') };
  } finally {
    // fail() sets the exit code; don't let it fail the test runner itself.
    process.exitCode = before;
  }
}

const has = (calls, method, p) => calls.some((c) => c.method === method && c.path === p);

test('main: a match creates the label, adds it, posts the comment and writes the summary', async (t) => {
  const gh = fakeGitHub({
    files: [
      { filename: 'packages/core-sdk/src/sdk/webviewMessageTypes.ts' },
      { filename: 'README.md' },
    ],
  });
  const { exitCode, summary } = await run(t, gh);
  assert.equal(exitCode, 0);
  const writes = gh.writes();
  assert.deepEqual(writes.find((c) => c.path === '/repos/o/r/labels').body, {
    name: 'contract:consumer-shapes-changed',
    color: 'b60205',
    description: labels.find((l) => l.name === 'contract:consumer-shapes-changed').description,
  });
  // Only the matched label is defined and added; the unmatched one is left out.
  assert.equal(writes.filter((c) => c.path === '/repos/o/r/labels').length, 1);
  assert.deepEqual(writes.find((c) => c.path === `${PR}/labels`).body, {
    labels: ['contract:consumer-shapes-changed'],
  });
  const [comment] = gh.state.comments;
  assert.ok(comment.body.startsWith(MARKER));
  assert.match(comment.body, /`packages\/core-sdk\/src\/sdk\/webviewMessageTypes\.ts`/);
  assert.doesNotMatch(comment.body, /README/);
  assert.match(summary, /`packages\/core-sdk\/src\/sdk\/webviewMessageTypes\.ts`/);
});

test('main: the label is defined before it is added to the PR', async (t) => {
  const gh = fakeGitHub({
    files: [{ filename: 'packages/core-sdk/src/sdk/webviewMessageTypes.ts' }],
  });
  await run(t, gh);
  // Added first, GitHub would have created it with the default color.
  const label = gh.state.repoLabels.find((l) => l.name === 'contract:consumer-shapes-changed');
  assert.equal(label.color, 'b60205');
  assert.ok(label.description);
});

test('main: a stale label definition is updated in place', async (t) => {
  const gh = fakeGitHub({
    files: [{ filename: 'packages/core-sdk/src/sdk/webviewMessageTypes.ts' }],
    repoLabels: [{ name: 'contract:consumer-shapes-changed', color: '000000', description: 'old' }],
  });
  await run(t, gh);
  assert.ok(has(gh.calls, 'PATCH', '/repos/o/r/labels/contract%3Aconsumer-shapes-changed'));
  assert.ok(!has(gh.calls, 'POST', '/repos/o/r/labels'));
  const label = gh.state.repoLabels.find((l) => l.name === 'contract:consumer-shapes-changed');
  assert.equal(label.color, 'b60205');
  assert.match(label.description, /^Touches a consumer-facing contract/);
});

test('main: a second run with nothing new makes no writes', async (t) => {
  const gh = fakeGitHub({
    files: [{ filename: 'packages/core-sdk/src/sdk/webviewMessageTypes.ts' }],
  });
  await run(t, gh);
  gh.reset();
  const { exitCode } = await run(t, gh);
  assert.equal(exitCode, 0);
  assert.deepEqual(gh.writes(), []);
});

test('main: nothing matches: our labels and sticky comment go, other labels stay', async (t) => {
  const gh = fakeGitHub({
    files: [{ filename: 'README.md' }],
    repoLabels: [{ name: 'contract:consumer-shapes-changed', color: 'b60205' }],
    prLabels: [{ name: 'Contract:Consumer-Shapes-Changed' }, { name: 'bug' }],
    comments: [{ id: 1, user: BOT, body: `${MARKER}\nold` }],
  });
  const { exitCode } = await run(t, gh);
  assert.equal(exitCode, 0);
  // Removed with the PR's own spelling; the manual label is not touched.
  assert.ok(has(gh.calls, 'DELETE', `${PR}/labels/Contract%3AConsumer-Shapes-Changed`));
  assert.deepEqual(gh.state.prLabels, [{ name: 'bug' }]);
  assert.ok(has(gh.calls, 'DELETE', '/repos/o/r/issues/comments/1'));
  assert.deepEqual(gh.state.comments, []);
});

test('main: a changed match edits the sticky comment, not a second one', async (t) => {
  const gh = fakeGitHub({
    files: [{ filename: 'packages/core-sdk/src/sdk/webviewMessageTypes.ts' }],
    comments: [{ id: 1, user: BOT, body: `${MARKER}\nold` }],
  });
  await run(t, gh);
  assert.ok(has(gh.calls, 'PATCH', '/repos/o/r/issues/comments/1'));
  assert.ok(!has(gh.calls, 'POST', `${PR}/comments`));
  assert.equal(gh.state.comments.length, 1);
  assert.match(gh.state.comments[0].body, /webviewMessageTypes\.ts/);
});

test("main: someone else's comment with the marker is never edited or deleted", async (t) => {
  const forged = { id: 1, user: { login: 'mallory' }, body: `${MARKER}\nmine` };
  const match = fakeGitHub({
    files: [{ filename: 'packages/core-sdk/src/sdk/webviewMessageTypes.ts' }],
    comments: [forged],
  });
  await run(t, match);
  assert.ok(has(match.calls, 'POST', `${PR}/comments`));
  assert.deepEqual(match.state.comments[0], forged);

  const none = fakeGitHub({ files: [{ filename: 'README.md' }], comments: [forged] });
  await run(t, none);
  assert.deepEqual(none.writes(), []);
});

test('main: a renamed file matches on its old path', async (t) => {
  const gh = fakeGitHub({
    files: [
      {
        filename: 'docs/old-index.ts',
        previous_filename: 'packages/core-sdk/src/sdk/webviewMessageTypes.ts',
      },
    ],
  });
  await run(t, gh);
  assert.deepEqual(gh.state.prLabels, [{ name: 'contract:consumer-shapes-changed' }]);
});

test('main: files past the first page are classified', async (t) => {
  const files = Array.from({ length: 150 }, (_, i) => ({ filename: `docs/${i}.md` }));
  files.push({ filename: 'packages/core-sdk/src/sdk/webviewMessageTypes.ts' });
  const gh = fakeGitHub({ files });
  await run(t, gh);
  const pages = gh.calls.filter((c) => c.path === '/repos/o/r/pulls/7/files').map((c) => c.page);
  assert.deepEqual(pages, [1, 2]);
  assert.deepEqual(gh.state.prLabels, [{ name: 'contract:consumer-shapes-changed' }]);
});

test('main: a cut-short file list adds labels but removes nothing, keeps and notes the comment', async (t) => {
  const gh = fakeGitHub({
    files: [{ filename: 'packages/core-sdk/src/sdk/webviewMessageTypes.ts' }],
    changedFiles: 5000,
    prLabels: [{ name: 'e2e:tests-changed' }],
    comments: [{ id: 1, user: BOT, body: `${MARKER}\nold` }],
  });
  const { exitCode, logs } = await run(t, gh);
  assert.equal(exitCode, 0);
  assert.ok(!gh.writes().some((c) => c.method === 'DELETE'));
  assert.deepEqual(gh.state.prLabels.map((l) => l.name).sort(), [
    'contract:consumer-shapes-changed',
    'e2e:tests-changed',
  ]);
  assert.match(gh.state.comments[0].body, /first 3000 changed files/);
  assert.ok(logs.some((l) => l.startsWith('::warning title=PR labeler::Only 1 of 5000')));
});

test('main: a cut-short list with no match still posts the note and keeps the comment', async (t) => {
  const gh = fakeGitHub({
    files: [{ filename: 'README.md' }],
    changedFiles: 4000,
    prLabels: [{ name: 'contract:consumer-shapes-changed' }],
    comments: [{ id: 1, user: BOT, body: `${MARKER}\nold` }],
  });
  await run(t, gh);
  assert.deepEqual(gh.state.prLabels, [{ name: 'contract:consumer-shapes-changed' }]);
  assert.equal(gh.state.comments.length, 1);
  assert.match(gh.state.comments[0].body, /first 3000 changed files/);
});

test('main: a label created meanwhile (422) or already removed (404) is fine', async (t) => {
  const gh = fakeGitHub({
    files: [{ filename: 'packages/core-sdk/src/sdk/webviewMessageTypes.ts' }],
    prLabels: [{ name: 'e2e:tests-changed' }],
    fail: {
      'POST /repos/o/r/labels': [422, { errors: [{ code: 'already_exists' }] }],
      [`DELETE ${PR}/labels/e2e%3Atests-changed`]: [404, { message: 'Label does not exist' }],
    },
  });
  const { exitCode } = await run(t, gh);
  assert.equal(exitCode, 0);
  assert.ok(has(gh.calls, 'POST', `${PR}/labels`));
  assert.ok(has(gh.calls, 'DELETE', `${PR}/labels/e2e%3Atests-changed`));
});

test('main: a 422 that is not already_exists fails the job', async (t) => {
  const gh = fakeGitHub({
    files: [{ filename: 'packages/core-sdk/src/sdk/webviewMessageTypes.ts' }],
    fail: { 'POST /repos/o/r/labels': [422, { errors: [{ code: 'invalid' }] }] },
  });
  const { exitCode, logs } = await run(t, gh);
  assert.equal(exitCode, 1);
  assert.ok(logs.some((l) => l.startsWith('::error title=PR labeler::labels: POST')));
});

test('main: a 401 on labels fails the job, and the comment still syncs', async (t) => {
  const gh = fakeGitHub({
    files: [{ filename: 'packages/core-sdk/src/sdk/webviewMessageTypes.ts' }],
    fail: { 'GET /repos/o/r/labels': [401, { message: 'Bad credentials' }] },
  });
  const { exitCode, logs } = await run(t, gh);
  assert.equal(exitCode, 1);
  assert.ok(logs.some((l) => l.startsWith('::error title=PR labeler::labels: GET')));
  assert.ok(has(gh.calls, 'POST', `${PR}/comments`));
});

test('main: a 5xx on a GET is retried', async (t) => {
  const gh = fakeGitHub({
    files: [{ filename: 'packages/core-sdk/src/sdk/webviewMessageTypes.ts' }],
  });
  let failed = false;
  const flaky = {
    fetchFn: async (url, init) => {
      if (!failed && new URL(url).pathname === '/repos/o/r/pulls/7/files') {
        failed = true;
        return new Response('boom', { status: 502 });
      }
      return gh.fetchFn(url, init);
    },
  };
  const { exitCode } = await run(t, flaky);
  assert.equal(exitCode, 0);
  assert.deepEqual(gh.state.prLabels, [{ name: 'contract:consumer-shapes-changed' }]);
});

test('main: bad label definitions fail before any API call', async (t) => {
  const { exitCode, logs } = await run(t, null, {
    defs: [{ name: 'x', color: 'red', paths: ['**'] }],
  });
  assert.equal(exitCode, 1);
  assert.ok(logs.some((l) => l.includes('color must be 6-digit hex')));
});

test('main: not a pull_request event: no API call', async (t) => {
  const { exitCode } = await run(t, null, { event: { push: {} } });
  assert.equal(exitCode, 0);
});

test('main: missing environment fails before any API call', async (t) => {
  const { exitCode, logs } = await run(t, null, { env: { GITHUB_TOKEN: '' } });
  assert.equal(exitCode, 1);
  assert.ok(logs.some((l) => l.includes('Missing GITHUB_TOKEN')));
});

test('main: a file name in the comment cannot inject markdown', async (t) => {
  const gh = fakeGitHub({
    files: [{ filename: 'packages/core-sdk/src/sdk/contracts/a`@org/team [x](http://e).ts' }],
  });
  await run(t, gh);
  const body = gh.state.comments[0].body;
  assert.ok(body.includes('`packages/core-sdk/src/sdk/contracts/a?@org/team [x](http://e).ts`'));
});

test('main: a sticky comment past the first page is found and edited', async (t) => {
  const others = Array.from({ length: 250 }, (_, i) => ({
    id: i + 1,
    user: { login: `user${i}` },
    body: 'lgtm',
  }));
  others[120] = { id: 121, user: BOT, body: `${MARKER}\nold` };
  const gh = fakeGitHub({
    files: [{ filename: 'packages/core-sdk/src/sdk/webviewMessageTypes.ts' }],
    comments: others,
  });
  await run(t, gh);
  const pages = gh.calls.filter((c) => c.path === `${PR}/comments`).map((c) => c.page);
  // Page 3 exists but is never fetched: the walk stops once the sticky is found.
  assert.deepEqual(pages, [1, 2]);
  assert.ok(has(gh.calls, 'PATCH', '/repos/o/r/issues/comments/121'));
  assert.ok(!has(gh.calls, 'POST', `${PR}/comments`));
});

test('main: exactly 3000 listed files counts as cut short, even if the total agrees', async (t) => {
  const files = Array.from({ length: 3000 }, (_, i) => ({ filename: `docs/${i}.md` }));
  const gh = fakeGitHub({
    files,
    changedFiles: 3000,
    prLabels: [{ name: 'contract:consumer-shapes-changed' }],
    comments: [{ id: 1, user: BOT, body: `${MARKER}\nold` }],
  });
  await run(t, gh);
  assert.ok(!gh.writes().some((c) => c.method === 'DELETE'));
  assert.match(gh.state.comments[0].body, /first 3000 changed files/);
});

/** Run main() in workflow_run mode: the PR number comes from a file, as the artifact gives it. */
async function runFromRun(t, gh, { number = '7\n', sha = 'abc', env = {} } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'label-pr-num-'));
  const file = path.join(dir, 'pr-number.txt');
  writeFileSync(file, number);
  try {
    return await run(t, gh, {
      event: { workflow_run: {} },
      env: {
        LABELER_EVENT: 'workflow_run',
        PR_NUMBER_FILE: file,
        WORKFLOW_RUN_HEAD_SHA: sha,
        ...env,
      },
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const openPr = (extra = {}) => ({
  state: 'open',
  head: { sha: 'abc', repo: { fork: false } },
  ...extra,
});

const CONTRACT_FILE = { filename: 'packages/core-sdk/src/sdk/webviewMessageTypes.ts' };

test('workflow_run: a PR number that is not a plain integer fails before any API call', async (t) => {
  for (const number of ['7/../../x', '7 8', '-1', '', '0x7', '7;id']) {
    const { exitCode, logs } = await runFromRun(t, null, { number });
    assert.equal(exitCode, 1, JSON.stringify(number));
    assert.ok(logs.some((l) => l.includes('not a plain integer')));
  }
});

test('workflow_run: an oversized PR number artifact fails before any API call', async (t) => {
  const { exitCode, logs } = await runFromRun(t, null, { number: `7${' '.repeat(100)}\n` });
  assert.equal(exitCode, 1);
  assert.ok(logs.some((l) => l.includes('PR number artifact is too large')));
});

test('workflow_run: a missing PR number artifact fails clearly before any API call', async (t) => {
  const missing = path.join(tmpdir(), 'label-pr-no-such-dir', 'pr-number.txt');
  const { exitCode, logs } = await runFromRun(t, null, { env: { PR_NUMBER_FILE: missing } });
  assert.equal(exitCode, 1);
  assert.ok(logs.some((l) => l.includes('PR number artifact missing')));
});

test('workflow_run: a head sha that moved is skipped without writes', async (t) => {
  const gh = fakeGitHub({ files: [CONTRACT_FILE], pr: openPr() });
  const { exitCode, logs } = await runFromRun(t, gh, { sha: 'older' });
  assert.equal(exitCode, 0);
  assert.ok(logs.some((l) => l.includes('PR head moved, skipping')));
  assert.deepEqual(
    gh.calls.map((c) => c.path),
    ['/repos/o/r/pulls/7']
  );
});

test('workflow_run: a closed PR is skipped without writes', async (t) => {
  const gh = fakeGitHub({ files: [CONTRACT_FILE], pr: openPr({ state: 'closed' }) });
  const { exitCode, logs } = await runFromRun(t, gh);
  assert.equal(exitCode, 0);
  assert.ok(logs.some((l) => l.includes('PR is not open')));
  assert.deepEqual(gh.writes(), []);
});

test('workflow_run: a matching head sha labels the PR and posts the comment', async (t) => {
  const gh = fakeGitHub({ files: [CONTRACT_FILE], pr: openPr() });
  const { exitCode } = await runFromRun(t, gh);
  assert.equal(exitCode, 0);
  assert.deepEqual(gh.state.prLabels, [{ name: 'contract:consumer-shapes-changed' }]);
  assert.equal(gh.state.comments.length, 1);
});

test('workflow_run: the PR is fetched once', async (t) => {
  const gh = fakeGitHub({ files: [CONTRACT_FILE], pr: openPr() });
  await runFromRun(t, gh);
  const prGets = gh.calls.filter((c) => c.method === 'GET' && c.path === '/repos/o/r/pulls/7');
  assert.equal(prGets.length, 1);
});

test('workflow_run: a deleted fork (head.repo null) is labelled like any other PR', async (t) => {
  const gh = fakeGitHub({
    files: [CONTRACT_FILE],
    pr: openPr({ head: { sha: 'abc', repo: null } }),
  });
  const { exitCode } = await runFromRun(t, gh);
  assert.equal(exitCode, 0);
  assert.deepEqual(gh.state.prLabels, [{ name: 'contract:consumer-shapes-changed' }]);
});

test('workflow_run: missing PR_NUMBER_FILE or head sha fails before any API call', async (t) => {
  const { exitCode, logs } = await runFromRun(t, null, { env: { WORKFLOW_RUN_HEAD_SHA: '' } });
  assert.equal(exitCode, 1);
  assert.ok(logs.some((l) => l.includes('Missing PR_NUMBER_FILE')));
});
