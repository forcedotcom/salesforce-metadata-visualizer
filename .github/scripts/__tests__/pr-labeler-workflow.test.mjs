/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

// Guards for prLabeler.yml (workflow_run, write token: must never run code from
// the PR or trust its artifact) and prLabelerTrigger.yml (pull_request, no
// token scopes, only uploads the PR number). Run with `npm run test:scripts`.
// The workflow is parsed as YAML and checked against an allowlist, so quoting,
// flow style and key order cannot slip past. Anything not listed fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

const workflow = parse(
  readFileSync(new URL('../../workflows/prLabeler.yml', import.meta.url), 'utf8')
);
const trigger = parse(
  readFileSync(new URL('../../workflows/prLabelerTrigger.yml', import.meta.url), 'utf8')
);
const jobs = Object.values(workflow.jobs ?? {});
const steps = jobs.flatMap((job) => job.steps ?? []);

/** Exactly these actions may run in the write-token job, pinned to a full commit SHA. */
const ALLOWED_USES = [
  /^actions\/checkout@[0-9a-f]{40}$/,
  /^actions\/download-artifact@[0-9a-f]{40}$/,
  /^actions\/setup-node@[0-9a-f]{40}$/,
];
const ALLOWED_CHECKOUT_WITH = ['persist-credentials'];

test('prLabeler: runs on workflow_run of the trigger workflow only', () => {
  assert.deepEqual(Object.keys(workflow.on), ['workflow_run']);
  assert.deepEqual(workflow.on.workflow_run.workflows, [trigger.name]);
  assert.deepEqual(workflow.on.workflow_run.types, ['completed']);
  assert.equal(
    jobs[0].if,
    "github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'pull_request'"
  );
});

test('prLabeler: has exactly one job', () => {
  assert.equal(jobs.length, 1);
});

test('prLabeler: checks out the base branch only', () => {
  const checkouts = steps.filter((s) => String(s.uses ?? '').startsWith('actions/checkout@'));
  assert.equal(checkouts.length, 1);
  // Only persist-credentials: no `ref`, `repository`, `path` etc. that could
  // point the checkout at the PR head or a fork.
  assert.deepEqual(Object.keys(checkouts[0].with ?? {}), ALLOWED_CHECKOUT_WITH);
  assert.equal(checkouts[0].with['persist-credentials'], false);
});

test('prLabeler: nothing reads the PR head', () => {
  // Whole-file check on the parsed tree (comments are gone), covering env, if, run and with.
  // workflow_run.head_sha / head_repository / display_title / id are used only for
  // the script's stale check and the concurrency group. display_title comes from
  // the trigger's run-name, which a fork controls; head_repository.full_name is
  // set by GitHub and is what actually scopes the group.
  const text = JSON.stringify(workflow);
  assert.doesNotMatch(text, /pull_request\.head|head_ref|\.head\.sha|merge_commit_sha/);
  assert.doesNotMatch(text, /workflow_run\.pull_requests|workflow_run\.head_commit/);
});

test('prLabeler: only allowlisted actions and the labeler script run', () => {
  const runs = [];
  for (const step of steps) {
    const known = ['name', 'uses', 'with', 'env', 'run', 'id', 'if'];
    assert.deepEqual(
      Object.keys(step).filter((k) => !known.includes(k)),
      [],
      `unexpected step keys in ${JSON.stringify(step.name ?? step.uses ?? step.run)}`
    );
    if (step.uses !== undefined) {
      assert.ok(
        ALLOWED_USES.some((re) => re.test(String(step.uses))),
        `action not allowed: ${step.uses}`
      );
      assert.equal(step.run, undefined, 'a step cannot have both uses and run');
    } else {
      runs.push(String(step.run).trim());
    }
  }
  assert.deepEqual(runs, ['node .github/scripts/label-pr.mjs']);
});

test('prLabeler: no run script interpolates an expression (artifact is untrusted)', () => {
  for (const step of steps) assert.doesNotMatch(String(step.run ?? ''), /\$\{\{/);
});

test('prLabeler: the artifact comes from the triggering run only', () => {
  const download = steps.find((s) => String(s.uses ?? '').startsWith('actions/download-artifact@'));
  assert.equal(download.with['run-id'], '${{ github.event.workflow_run.id }}');
  assert.equal(download.with['github-token'], '${{ secrets.GITHUB_TOKEN }}');
});

test('prLabeler: token scope stays minimal', () => {
  assert.deepEqual(workflow.permissions, {
    contents: 'read',
    'pull-requests': 'write',
    actions: 'read', // download the artifact of another run
  });
  // No job may widen it.
  for (const job of jobs) assert.equal(job.permissions, undefined);
});

test('prLabeler: a timeout bounds the write-token job', () => {
  for (const job of jobs) assert.ok(Number.isInteger(job['timeout-minutes']));
});

const triggerJobs = Object.values(trigger.jobs ?? {});
const triggerSteps = triggerJobs.flatMap((job) => job.steps ?? []);

test('prLabelerTrigger: runs on pull_request only', () => {
  assert.deepEqual(Object.keys(trigger.on), ['pull_request']);
});

test('prLabelerTrigger: skips our own release PRs and title edits', () => {
  const cond = triggerJobs[0].if;
  assert.match(cond, /github\.event\.action != 'edited' \|\| github\.event\.changes\.base/);
  assert.match(cond, /startsWith\(github\.event\.pull_request\.head\.ref, 'release\/'\)/);
  assert.match(cond, /head\.repo\.full_name == github\.repository/);
});

test('prLabelerTrigger: no token scopes, no secrets, no checkout', () => {
  assert.deepEqual(trigger.permissions, {});
  for (const job of triggerJobs) assert.equal(job.permissions, undefined);
  const text = JSON.stringify(trigger);
  assert.doesNotMatch(text, /secrets\./);
  assert.doesNotMatch(text, /actions\/checkout/);
});

test('prLabelerTrigger: only uploads the artifact, and no run script interpolates', () => {
  for (const step of triggerSteps) {
    if (step.uses !== undefined)
      assert.match(String(step.uses), /^actions\/upload-artifact@[0-9a-f]{40}$/);
    else assert.doesNotMatch(String(step.run), /\$\{\{/);
  }
  assert.equal(triggerSteps.filter((s) => s.uses !== undefined).length, 1);
});

test('prLabeler: one concurrency group per PR, not per branch', () => {
  assert.equal(trigger['run-name'], 'PR Labeler Trigger #${{ github.event.pull_request.number }}');
  assert.equal(
    jobs[0].concurrency.group,
    'pr-labeler-${{ github.event.workflow_run.head_repository.full_name }}-${{ github.event.workflow_run.display_title }}'
  );
});
