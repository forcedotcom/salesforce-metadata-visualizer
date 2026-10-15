/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

// Guards prLabeler.yml. It runs on pull_request_target with a write token, so it
// must only ever run trusted base-branch code. The workflow is parsed, not
// grepped: quoting, flow style and key order can't slip past. Run with
// `npm run test:scripts` (node:test, no jest).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

const wf = parse(readFileSync(new URL('../../workflows/prLabeler.yml', import.meta.url), 'utf8'));
const jobs = Object.values(wf.jobs);
const job = jobs[0];
const steps = job.steps;
const checkouts = steps.filter((s) => s.uses?.startsWith('actions/checkout'));

test('triggers on pull_request_target only', () => {
  assert.deepEqual(Object.keys(wf.on), ['pull_request_target']);
});

test('has exactly one job', () => {
  assert.equal(jobs.length, 1);
});

test('checks out the base branch only, without persisting credentials', () => {
  assert.equal(checkouts.length, 1);
  // Only persist-credentials: no ref, repository, path or token (a ref would be the PR head).
  assert.deepEqual(checkouts[0].with, { 'persist-credentials': false });
});

test('no step reads the PR head', () => {
  const head = /pull_request\.head|head_ref|head\.sha|refs\/pull|github\.head/;
  assert.doesNotMatch(JSON.stringify(steps), head);
});

test('steps use only allowlisted actions and run only the labeler script', () => {
  const allowed = [/^actions\/checkout@v\d+$/, /^actions\/setup-node@v\d+$/];
  for (const step of steps) {
    if (step.uses) {
      assert.ok(
        allowed.some((re) => re.test(step.uses)),
        `action not allowed: ${step.uses}`
      );
    } else {
      assert.equal(step.run?.trim(), 'node .github/scripts/label-pr.mjs');
    }
  }
  assert.equal(steps.filter((s) => s.run).length, 1);
});

test('the only secret passed is the job token', () => {
  const env = steps.flatMap((s) => Object.entries(s.env ?? {}));
  assert.deepEqual(env, [['GITHUB_TOKEN', '${{ secrets.GITHUB_TOKEN }}']]);
  assert.doesNotMatch(JSON.stringify(steps), /secrets\.(?!GITHUB_TOKEN\b)/);
});

test('token scope is minimal', () => {
  assert.deepEqual(wf.permissions, { contents: 'read', 'pull-requests': 'write' });
  assert.equal(job.permissions, undefined); // nothing wider added per job
});

test('the job has a timeout', () => {
  assert.ok(Number.isInteger(job['timeout-minutes']));
  assert.ok(job['timeout-minutes'] <= 10);
});

test('an edit only reruns when the base branch changed', () => {
  assert.match(job.if, /github\.event\.action != 'edited' \|\| github\.event\.changes\.base/);
});
