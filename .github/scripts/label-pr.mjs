#!/usr/bin/env node

/**
 * label-pr.mjs — Apply path-based PR labels.
 *
 * Reads label definitions from ../labels.mjs, lists the files changed in the
 * current pull request, and for every label that declares `paths`:
 *   - applies the label if any changed file matches one of its glob patterns
 *   - removes the label otherwise
 *
 * Labels are created, or updated when color/description drift, from the
 * definition, so labels.mjs stays the source of truth. The repo's and PR's
 * labels are read once; only the calls that change something are made.
 *
 * When any label matches, a single sticky PR comment lists the matched labels
 * and the files behind them (deleted again once nothing matches). Over 15 files
 * per label, the comment links to the run summary, which lists them all.
 *
 * Errors: the job never fails on a match. Transient API errors (network, 5xx,
 * 429, rate-limit 403) are retried with backoff. Anything else (401, a
 * permission 403, 422, or retries used up) fails the job with an error
 * annotation. Labels and comment are separate steps, so one failing doesn't
 * skip the other.
 *
 * Environment (provided automatically by GitHub Actions):
 *   GITHUB_TOKEN       — token with pull-requests: write
 *   GITHUB_REPOSITORY  — "owner/repo"
 *   GITHUB_EVENT_PATH  — path to the event payload JSON
 *   GITHUB_STEP_SUMMARY, GITHUB_SERVER_URL, GITHUB_RUN_ID — run summary + its URL
 */

import { appendFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { labels } from '../labels.mjs';

const MARKER = '<!-- e2e-contract-labeler -->';
const MAX_COMMENT_FILES = 15; // per label; the run summary lists the rest
const BOT_LOGIN = 'github-actions[bot]'; // author of the sticky comment

/**
 * A changed file name as an inline code span. Names come from the PR (a fork
 * can pick them), so backticks and control chars are replaced: they could
 * close the span and inject markdown, links or @mentions into the bot comment.
 */
export function codeSpan(file) {
  return `\`${file.replace(/[`\u0000-\u001f\u007f]/g, '?')}\``;
}

/** Does a repo-relative path match a glob? Node's built-in glob: `*` stays in one folder, `**` spans zero or more. */
export function matchesPath(file, glob) {
  return path.posix.matchesGlob(file, glob);
}

// matchesGlob landed in Node 22.5; engines allows 22.0, so say so up front
// instead of a TypeError mid-run.
if (typeof path.posix.matchesGlob !== 'function') {
  throw new Error(`label-pr.mjs needs Node >= 22.5 (path.matchesGlob); this is ${process.version}`);
}

/** Map each path-driven label to the changed files it matches (empty = no match). */
export function classify(changed, defs = labels) {
  return defs
    .filter((label) => label.paths?.length) // manual labels are not path-driven
    .map((label) => ({
      label,
      files: changed.filter((file) => label.paths.some((glob) => matchesPath(file, glob))),
    }));
}

/**
 * Markdown for the matched labels and their files, or null when nothing matched.
 * With `max`, each label lists at most `max` files, then links to `fullListUrl`.
 */
function renderLabels(matches, { header = [], max = Infinity, fullListUrl } = {}) {
  const hits = matches.filter((m) => m.files.length);
  if (!hits.length) return null;
  const md = [...header, '### Contract / e2e change labels', ''];
  for (const { label, files } of hits) {
    md.push(`**\`${label.name}\`** — ${label.description}`);
    for (const f of files.slice(0, max)) md.push(`- ${codeSpan(f)}`);
    const more = files.length - max;
    if (more > 0) md.push(`- …and ${more} more — [full list](${fullListUrl})`);
    md.push('');
  }
  return md.join('\n');
}

/**
 * Sticky comment body. Caps each label at MAX_COMMENT_FILES so the body stays
 * under GitHub's 65,536-char limit; the full list is in the run summary.
 */
export function renderComment(matches, runUrl) {
  return renderLabels(matches, { header: [MARKER], max: MAX_COMMENT_FILES, fullListUrl: runUrl });
}

/**
 * A changed file name for the job log: JSON-quoted, so newlines and control
 * chars become escapes and no log line can start with a `::` workflow command.
 */
export function logSafe(file) {
  return JSON.stringify(file);
}

/**
 * Our sticky comment among the PR's comments, or undefined. Only the bot's own
 * counts: anyone can post the marker, and we must not edit or delete their
 * comment with the write token.
 */
export function findSticky(comments) {
  return comments.find((c) => c.user?.login === BOT_LOGIN && c.body?.includes(MARKER));
}

/** Run summary body: every matched file, uncapped. */
export function renderSummary(matches) {
  return renderLabels(matches);
}

async function main() {
  const token = process.env.GITHUB_TOKEN;
  const repository = process.env.GITHUB_REPOSITORY;
  const eventPath = process.env.GITHUB_EVENT_PATH;

  if (!token || !repository || !eventPath) {
    console.error('Missing GITHUB_TOKEN, GITHUB_REPOSITORY, or GITHUB_EVENT_PATH.');
    process.exit(1);
  }

  const [owner, repo] = repository.split('/');
  const event = JSON.parse(readFileSync(eventPath, 'utf8'));
  const prNumber = event.pull_request?.number;

  if (!prNumber) {
    console.log('Not a pull_request event — nothing to do.');
    return;
  }

  const API = 'https://api.github.com';
  const baseHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  /** Call the GitHub REST API, retrying transient errors. Throws on any other non-2xx. */
  async function gh(path, options = {}) {
    const res = await fetchWithRetry(fetch, `${API}${path}`, {
      ...options,
      headers: { ...baseHeaders, ...(options.headers ?? {}) },
    });
    if (!res.ok) {
      const body = await res.text();
      const err = new Error(`${options.method ?? 'GET'} ${path} -> ${res.status}: ${body}`);
      Object.assign(err, { status: res.status, body });
      throw err;
    }
    return res;
  }

  /** Fetch the pages of a list endpoint; with `stopWhen`, stop at the first page it accepts. */
  async function list(path, { stopWhen } = {}) {
    const items = [];
    for (let page = 1; ; page++) {
      const res = await gh(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
      const batch = await res.json();
      if (!Array.isArray(batch)) throw new Error(`GET ${path}: expected a list`);
      items.push(...batch);
      if (batch.length < 100 || stopWhen?.(batch)) break;
    }
    return items;
  }

  const repoPath = `/repos/${owner}/${repo}`;
  const issuePath = `${repoPath}/issues/${prNumber}`;
  const enc = encodeURIComponent;

  /** Bring the PR's labels in line with `matches`, calling only for what differs. */
  async function syncLabels(matches) {
    const [repoLabels, prLabels] = await Promise.all([
      list(`${repoPath}/labels`),
      list(`${issuePath}/labels`),
    ]);
    const plan = planLabels(matches, repoLabels, prLabels);
    const def = (label) =>
      JSON.stringify({
        name: label.name,
        color: label.color,
        description: label.description ?? '',
      });
    // Definitions first: adding a label that doesn't exist yet would create it
    // with a default color.
    await Promise.all([
      ...plan.create.map((l) =>
        gh(`${repoPath}/labels`, { method: 'POST', body: def(l) }).catch((err) => {
          // Created meanwhile (another run, or a lost reply): it exists, so carry on.
          if (!(err.status === 422 && err.body?.includes('already_exists'))) throw err;
        })
      ),
      ...plan.update.map((l) =>
        gh(`${repoPath}/labels/${enc(l.name)}`, { method: 'PATCH', body: def(l) })
      ),
    ]);
    await Promise.all([
      plan.add.length &&
        gh(`${issuePath}/labels`, { method: 'POST', body: JSON.stringify({ labels: plan.add }) }),
      ...plan.remove.map((name) => gh(`${issuePath}/labels/${enc(name)}`, { method: 'DELETE' })),
    ]);
    console.log(`Labels: add [${plan.add}], remove [${plan.remove}]`);
  }

  /** Create, update or delete the one sticky comment. */
  async function syncComment(body) {
    // Comments come oldest first and ours is usually early: stop paging once found.
    const existing = findSticky(
      await list(`${issuePath}/comments`, { stopWhen: (page) => Boolean(findSticky(page)) })
    );
    if (body && existing) {
      if (existing.body === body) return;
      await gh(`${repoPath}/issues/comments/${existing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ body }),
      });
    } else if (body) {
      await gh(`${issuePath}/comments`, { method: 'POST', body: JSON.stringify({ body }) });
    } else if (existing) {
      await gh(`${repoPath}/issues/comments/${existing.id}`, { method: 'DELETE' });
    }
  }

  const changed = (await list(`/repos/${owner}/${repo}/pulls/${prNumber}/files`)).map(
    (f) => f.filename
  );
  console.log(`Changed files (${changed.length}):`);
  // JSON-quoted: names come from the PR, and a raw newline + `::error::` (or
  // `::stop-commands::`) would run as a workflow command in this write-token job.
  for (const f of changed) console.log(`  ${logSafe(f)}`);

  const matches = classify(changed);

  // Full file list goes to the run summary; the comment links to it when capped.
  const summary = renderSummary(matches);
  if (summary && process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
  const runUrl = `${process.env.GITHUB_SERVER_URL ?? 'https://github.com'}/${repository}/actions/runs/${process.env.GITHUB_RUN_ID}`;

  // Independent steps: one failing must not skip the other. Fail the job after
  // both have run, so a real error (401/403/422, or retries used up) is seen.
  const steps = await Promise.allSettled([
    syncLabels(matches),
    syncComment(renderComment(matches, runUrl)),
  ]);
  for (const [i, step] of steps.entries()) {
    if (step.status === 'rejected') fail(`${['labels', 'comment'][i]}: ${step.reason?.message}`);
  }
}

const MAX_ATTEMPTS = 4; // 1 try + 3 retries
const MAX_DELAY_MS = 60_000; // a longer wait (e.g. hourly rate-limit reset) is not worth holding the job

/**
 * How long to wait before retrying a response, or null when it is not
 * transient. Transient: 429, 5xx, and a 403 from rate limiting (GitHub sends
 * `retry-after` or `x-ratelimit-remaining: 0`). A plain 403 (no permission),
 * 401, 404 and 422 need a human, so they are not retried.
 *
 * `unsafe` (POST): a 5xx may come after the write took effect, so a retry could
 * post a second comment. Only rate limits are retried then: GitHub rejects
 * those before doing anything.
 */
export function retryDelay(status, headers, attempt, { unsafe = false, now = Date.now() } = {}) {
  const rateLimited =
    status === 429 ||
    (status === 403 &&
      (headers.get('retry-after') || headers.get('x-ratelimit-remaining') === '0'));
  if (!rateLimited && (unsafe || status < 500)) return null;
  let ms = 1000 * 2 ** attempt; // 1s, 2s, 4s
  const after = Number(headers.get('retry-after'));
  const reset = Number(headers.get('x-ratelimit-reset')); // epoch seconds
  if (after > 0) ms = after * 1000;
  else if (headers.get('x-ratelimit-remaining') === '0' && reset > 0) ms = reset * 1000 - now;
  return ms <= MAX_DELAY_MS ? Math.max(ms, 0) : null;
}

/**
 * `fetch` with retries for transient failures (network errors and the
 * statuses `retryDelay` accepts). A POST is not retried after a network
 * error: it may have gone through. Returns the last response; the caller
 * decides what a non-2xx means.
 */
export async function fetchWithRetry(fetchFn, url, init, { sleep = defaultSleep } = {}) {
  const unsafe = init?.method === 'POST';
  for (let attempt = 0; ; attempt++) {
    const last = attempt === MAX_ATTEMPTS - 1;
    let res;
    try {
      res = await fetchFn(url, init);
    } catch (err) {
      if (last || unsafe) throw err; // network error: out of retries, or maybe already applied
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    const delay = res.ok || last ? null : retryDelay(res.status, res.headers, attempt, { unsafe });
    if (delay === null) return res;
    console.log(`${init?.method ?? 'GET'} ${url} -> ${res.status}, retry in ${delay} ms`);
    await sleep(delay);
  }
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Which label calls a run needs. `repoLabels` and `prLabels` are the API's
 * label objects. Returns definitions to create or update (color/description
 * drifted) and label names to add to or remove from the PR. Only touches
 * path-driven labels; anything else on the PR is left alone.
 */
export function planLabels(matches, repoLabels, prLabels) {
  const inRepo = new Map(repoLabels.map((l) => [l.name, l]));
  const onPr = new Set(prLabels.map((l) => l.name));
  const plan = { create: [], update: [], add: [], remove: [] };
  for (const { label, files } of matches) {
    if (files.length) {
      const current = inRepo.get(label.name);
      if (!current) plan.create.push(label);
      else if (
        current.color?.toLowerCase() !== label.color.toLowerCase() ||
        (current.description ?? '') !== (label.description ?? '')
      )
        plan.update.push(label);
      if (!onPr.has(label.name)) plan.add.push(label.name);
    } else if (onPr.has(label.name)) {
      plan.remove.push(label.name);
    }
  }
  return plan;
}

/** Report an error annotation on the run and mark the job failed. */
function fail(message) {
  // Workflow-command escaping, so the message can't end the annotation early.
  const escaped = message.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  console.log(`::error title=PR labeler::${escaped}`);
  process.exitCode = 1;
}

// argv[1] is unset under `node -e` / a REPL; only run main when executed directly.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main().catch((err) => fail(err?.message ?? String(err)));
}
