#!/usr/bin/env node
/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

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
 * per label, the comment links to the run summary, which lists them all. Both
 * are rendered against GitHub's size limits, so long or many paths can't make
 * the API reject them.
 *
 * The PR-files API lists at most 3000 files. When the list is cut short, labels
 * are added but never removed (a label that looks unmatched may not be), and
 * the sticky comment says so, even when nothing matched.
 *
 * Errors: the job never fails on a match. Transient API errors (network, 5xx,
 * 429, rate-limit 403, a request over 30 s) are retried with backoff, except a
 * POST that may have gone through (5xx, network error, timeout). Anything else (401, a
 * permission 403, 422, or retries used up) fails the job with an error
 * annotation. Labels and comment are separate steps, so one failing doesn't
 * skip the other.
 *
 * Environment (provided automatically by GitHub Actions):
 *   GITHUB_TOKEN       — token with pull-requests: write
 *   GITHUB_REPOSITORY  — "owner/repo"
 *   GITHUB_EVENT_PATH  — path to the event payload JSON
 *   GITHUB_STEP_SUMMARY, GITHUB_SERVER_URL, GITHUB_RUN_ID — run summary + its URL
 *
 * workflow_run mode (prLabeler.yml): with LABELER_EVENT=workflow_run the event
 * payload is not a pull_request one. The PR number comes from an artifact that
 * the PR's own workflow run wrote, so it is untrusted: only a plain integer is
 * accepted from it. The PR is then fetched from the API and must be open, with
 * a head sha equal to the run's (otherwise the run is skipped; a newer run
 * labels it). Everything else comes from the API, as in pull_request mode.
 *   LABELER_EVENT          — "workflow_run" to enable this mode
 *   PR_NUMBER_FILE         — path to the downloaded file holding the PR number
 *   WORKFLOW_RUN_HEAD_SHA  — head sha of the triggering run
 */

import { appendFileSync, existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { labels } from '../labels.mjs';

const MARKER = '<!-- e2e-contract-labeler -->';
const MAX_COMMENT_FILES = 15; // per label; the run summary lists the rest
const MAX_SHOWN_PATH = 300; // chars; longer names are cut in the middle in the comment
const COMMENT_LIMIT = 65_536; // GitHub's max comment body
const SUMMARY_LIMIT = 1024 * 1024; // GitHub's max step summary (1 MiB)
const FILES_API_LIMIT = 3000; // the PR-files API lists no more than this
const BOT_LOGIN = 'github-actions[bot]'; // author of the sticky comment

/**
 * A changed file name as an inline code span. Names come from the PR (a fork
 * can pick them), so backticks and control chars are replaced: they could
 * close the span and inject markdown, links or @mentions into the bot comment.
 * Every format char (bidi, zero-width, soft hyphen, tags: Unicode `Cf`) and
 * line/paragraph separator is replaced too: they can make the shown name
 * differ from the real one. So is a lone surrogate (`Cs`), e.g. half an emoji
 * left by `shorten`.
 */
export function codeSpan(file) {
  return `\`${file.replace(/[`\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/gu, '?')}\``;
}

/** `name` cut to `max` chars, keeping both ends (the file name is at the end). */
export function shorten(name, max) {
  if (name.length <= max) return name;
  const head = Math.floor((max - 1) / 3);
  return `${name.slice(0, head)}…${name.slice(name.length - (max - 1 - head))}`;
}

/** A placeholder for a leading `.` in a path segment (Private Use Area, never in a real name). */
const DOT = '\uE000';
const hideDots = (p) => p.replace(/(^|\/)\./g, `$1${DOT}`);

/**
 * Does a repo-relative path match a glob? Node's built-in glob: `*` stays in
 * one folder, `**` spans zero or more. Dotfiles match too (`test-data/**`
 * covers `test-data/.forceignore`): matchesGlob skips them and has no `dot`
 * option, so a leading dot is swapped for a placeholder in both the path and
 * the glob. A literal `.github/**` still matches only `.github`.
 */
export function matchesPath(file, glob) {
  return path.posix.matchesGlob(hideDots(file), hideDots(glob));
}

// matchesGlob landed in Node 22.5: fail up front, not with a TypeError mid-run.
if (typeof path.posix.matchesGlob !== 'function') {
  throw new Error(`label-pr.mjs needs Node >= 22.5 (path.matchesGlob); this is ${process.version}`);
}

/**
 * Paths a changed file touches: `[new]`, or `[new, old]` for a rename. Takes a
 * PR-files API entry (`filename`, `previous_filename`).
 */
const pathsOf = (f) => [f.filename, f.previous_filename].filter(Boolean);

/**
 * What is wrong with the label definitions, against GitHub's limits (empty =
 * fine). Over a limit, the create/update call gets a 422 and fails the job.
 */
export function labelProblems(defs = labels) {
  return defs.flatMap((l) => [
    ...(l.name.length > 50 ? [`${l.name}: name over 50 chars`] : []),
    ...((l.description ?? '').length > 100 ? [`${l.name}: description over 100 chars`] : []),
    ...(/^[0-9a-f]{6}$/i.test(l.color) ? [] : [`${l.name}: color must be 6-digit hex`]),
  ]);
}

/**
 * Map each path-driven label to the changed files it matches (empty = no match).
 * A rename matches on either path, so moving a file out of a watched path still counts.
 */
export function classify(changed, defs = labels) {
  return defs
    .filter((label) => label.paths?.length) // manual labels are not path-driven
    .map((label) => ({
      label,
      files: changed.filter((file) =>
        pathsOf(file).some((p) => label.paths.some((glob) => matchesPath(p, glob)))
      ),
    }));
}

/**
 * One changed file as markdown: `` `old` → `new` `` for a rename, else `` `new` ``.
 * Each path is cut to `maxPath` chars.
 */
export function fileEntry(f, maxPath = Infinity) {
  const [now, before] = pathsOf(f).map((p) => codeSpan(shorten(p, maxPath)));
  return before ? `${before} → ${now}` : now;
}

/** UTF-8 size of one markdown line plus its newline. Bytes, so it's never under GitHub's count. */
const lineSize = (line) => Buffer.byteLength(line) + 1;

/**
 * Markdown for the matched labels and their files, or null when nothing matched.
 * Each label lists at most `max` files and `more(n)` for the rest. The body
 * never exceeds `limit` bytes: every heading, and a worst-case `more` line for
 * labels not yet drawn, is held back first. A label's own `more` line is held
 * back only while it still has files left, so a label that fits shows them all.
 * With `always`, the header is returned even when nothing matched.
 */
function renderLabels(matches, { header = [], max = Infinity, maxPath, limit, more, always }) {
  const hits = matches.filter((m) => m.files.length);
  if (!hits.length) return always ? header.join('\n') : null;
  const heading = (label) => `**\`${label.name}\`** — ${label.description}`;
  const md = [...header, '### Contract / e2e change labels', ''];
  // Bytes a label needs at minimum: its heading, a `more` line, the blank line after.
  const fixed = ({ label, files }) =>
    lineSize(heading(label)) + lineSize(more(files.length)) + lineSize('');
  let room =
    limit -
    md.reduce((n, line) => n + lineSize(line), 0) -
    hits.reduce((n, hit) => n + fixed(hit), 0);
  for (const hit of hits) {
    const { label, files } = hit;
    md.push(heading(label));
    // This label's reserve is ours now: spend it on files, keep a `more` line if any are left.
    room += lineSize(more(files.length));
    let shown = 0;
    for (const f of files) {
      const line = `- ${fileEntry(f, maxPath)}`;
      const left = files.length - shown - 1;
      const needs = lineSize(line) + (left ? lineSize(more(left)) : 0);
      if (shown >= max || needs > room) break;
      md.push(line);
      room -= lineSize(line);
      shown++;
    }
    if (shown < files.length) {
      md.push(more(files.length - shown));
      room -= lineSize(more(files.length - shown));
    }
    md.push('');
  }
  return md.join('\n');
}

/**
 * Sticky comment body. Each label lists up to MAX_COMMENT_FILES files (paths
 * cut to MAX_SHOWN_PATH), then links to the run summary for the rest. With
 * `partial`, notes that GitHub listed only part of the PR's files, and the
 * comment is posted even when nothing matched.
 */
export function renderComment(matches, runUrl, { partial = false } = {}) {
  const note = partial
    ? [
        `> GitHub lists only the first ${FILES_API_LIMIT} changed files. Files past that were not checked, so labels are only added, never removed.`,
        '',
      ]
    : [];
  return renderLabels(matches, {
    header: [MARKER, ...note],
    always: partial, // the note matters even when nothing matched
    max: MAX_COMMENT_FILES,
    maxPath: MAX_SHOWN_PATH,
    limit: COMMENT_LIMIT,
    more: (n) => `- …and ${n} more — [full list](${runUrl})`,
  });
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

/** Run summary body: every matched file, up to GitHub's summary size limit. */
export function renderSummary(matches) {
  return renderLabels(matches, {
    limit: SUMMARY_LIMIT,
    more: (n) => `- …and ${n} more — over the summary size limit; the job log lists every file`,
  });
}

/**
 * The whole run. Inputs are injectable for tests; the defaults are what CI uses.
 * Failures are reported with `fail` (error annotation + exit code 1), not thrown.
 */
export async function main({
  env = process.env,
  fetchFn = globalThis.fetch,
  sleep = defaultSleep,
  defs = labels,
} = {}) {
  const token = env.GITHUB_TOKEN;
  const repository = env.GITHUB_REPOSITORY;
  const eventPath = env.GITHUB_EVENT_PATH;

  if (!token || !repository || !eventPath) {
    fail('Missing GITHUB_TOKEN, GITHUB_REPOSITORY, or GITHUB_EVENT_PATH.');
    return;
  }

  // Checked before any call, so a bad definition can't leave labels half-synced.
  const problems = labelProblems(defs);
  if (problems.length) {
    fail(`labels.mjs: ${problems.join('; ')}`);
    return;
  }

  const [owner, repo] = repository.split('/');
  const fromRun = env.LABELER_EVENT === 'workflow_run';
  let prNumber;
  if (fromRun) {
    // The PR itself is fetched below, once the API helpers exist.
    if (!env.PR_NUMBER_FILE || !env.WORKFLOW_RUN_HEAD_SHA) {
      fail('Missing PR_NUMBER_FILE or WORKFLOW_RUN_HEAD_SHA.');
      return;
    }
    // Untrusted file: refuse a big one before reading it into memory.
    if (!existsSync(env.PR_NUMBER_FILE)) {
      fail('PR number artifact missing.');
      return;
    }
    if (statSync(env.PR_NUMBER_FILE).size > 64) {
      fail('PR number artifact is too large.');
      return;
    }
    prNumber = readFileSync(env.PR_NUMBER_FILE, 'utf8').trim();
    if (!/^[0-9]+$/.test(prNumber)) {
      fail('PR number artifact is not a plain integer.');
      return;
    }
  } else {
    prNumber = JSON.parse(readFileSync(eventPath, 'utf8')).pull_request?.number;
    if (!prNumber) {
      console.log('Not a pull_request event — nothing to do.');
      return;
    }
  }

  const API = 'https://api.github.com';
  const baseHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  /** Call the GitHub REST API, retrying transient errors. Throws on any other non-2xx. */
  async function gh(path, options = {}) {
    const res = await fetchWithRetry(
      fetchFn,
      `${API}${path}`,
      { ...options, headers: { ...baseHeaders, ...(options.headers ?? {}) } },
      { sleep }
    );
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

  let pr;
  if (fromRun) {
    pr = await (await gh(`/repos/${owner}/${repo}/pulls/${prNumber}`)).json();
    if (pr.head?.sha !== env.WORKFLOW_RUN_HEAD_SHA) {
      console.log('PR head moved, skipping. A newer run will label it.');
      return;
    }
    if (pr.state !== 'open') {
      console.log('PR is not open, skipping.');
      return;
    }
  }

  const repoPath = `/repos/${owner}/${repo}`;
  const issuePath = `${repoPath}/issues/${prNumber}`;
  const enc = encodeURIComponent;

  /** A DELETE of something already gone (removed meanwhile, or a lost reply) is fine. */
  const gone = (err) => {
    if (err.status !== 404) throw err;
  };

  /** Bring the PR's labels in line with `matches`, calling only for what differs. */
  async function syncLabels(matches, { removeUnmatched }) {
    const [repoLabels, prLabels] = await Promise.all([
      list(`${repoPath}/labels`),
      list(`${issuePath}/labels`),
    ]);
    const plan = planLabels(matches, repoLabels, prLabels, { removeUnmatched });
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
      ...plan.remove.map((name) =>
        gh(`${issuePath}/labels/${enc(name)}`, { method: 'DELETE' }).catch(gone)
      ),
    ]);
    console.log(`Labels: add [${plan.add}], remove [${plan.remove}]`);
  }

  /**
   * Create, update or delete the one sticky comment. A cut-short file list
   * always has a body (the note), so the comment is never deleted then.
   */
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
      await gh(`${repoPath}/issues/comments/${existing.id}`, { method: 'DELETE' }).catch(gone);
    }
  }

  // previous_filename is set only for renames.
  const changed = (await list(`/repos/${owner}/${repo}/pulls/${prNumber}/files`)).map(
    ({ filename, previous_filename }) => ({ filename, previous_filename })
  );
  console.log(`Changed files (${changed.length}):`);
  // JSON-quoted: names come from the PR, and a raw newline + `::error::` (or
  // `::stop-commands::`) would run as a workflow command in this write-token job.
  for (const f of changed) {
    const [now, before] = pathsOf(f);
    console.log(`  ${before ? `${logSafe(before)} → ` : ''}${logSafe(now)}`);
  }

  // Capped by the API: a label that looks unmatched may match a file past the
  // cap, so nothing is removed then. The count is read fresh: on a re-run the
  // event payload is the original one and may be out of date. In workflow_run
  // mode the PR was just fetched above, so that copy is used.
  const fresh = pr ?? (await (await gh(`/repos/${owner}/${repo}/pulls/${prNumber}`)).json());
  const total = fresh.changed_files;
  const partial =
    changed.length >= FILES_API_LIMIT || (Number.isInteger(total) && changed.length < total);
  if (partial) {
    console.log(
      `::warning title=PR labeler::Only ${changed.length} of ${total ?? `${FILES_API_LIMIT}+`} changed files listed by GitHub; labels are added but not removed.`
    );
  }

  const matches = classify(changed, defs);

  // Full file list goes to the run summary; the comment links to it when capped.
  const summary = renderSummary(matches);
  if (summary && env.GITHUB_STEP_SUMMARY) {
    appendFileSync(env.GITHUB_STEP_SUMMARY, summary);
  }
  const runUrl = `${env.GITHUB_SERVER_URL ?? 'https://github.com'}/${repository}/actions/runs/${env.GITHUB_RUN_ID}`;

  // Independent steps: one failing must not skip the other. Fail the job after
  // both have run, so a real error (401/403/422, or retries used up) is seen.
  const steps = await Promise.allSettled([
    syncLabels(matches, { removeUnmatched: !partial }),
    syncComment(renderComment(matches, runUrl, { partial })),
  ]);
  for (const [i, step] of steps.entries()) {
    if (step.status === 'rejected') fail(`${['labels', 'comment'][i]}: ${step.reason?.message}`);
  }
}

const MAX_ATTEMPTS = 4; // 1 try + 3 retries
const REQUEST_TIMEOUT_MS = 30_000; // per attempt; a hung request counts as a network error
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
 * `fetch` with retries for transient failures (network errors, timeouts and
 * the statuses `retryDelay` accepts). A POST is not retried after a network
 * error or timeout: it may have gone through. Returns the last response; the
 * caller decides what a non-2xx means.
 *
 * Each attempt gets REQUEST_TIMEOUT_MS, which also bounds reading the body
 * (a stalled body is a hang too).
 */
export async function fetchWithRetry(fetchFn, url, init, { sleep = defaultSleep } = {}) {
  const unsafe = init?.method === 'POST';
  for (let attempt = 0; ; attempt++) {
    const last = attempt === MAX_ATTEMPTS - 1;
    let res;
    try {
      res = await fetchFn(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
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
 * path-driven labels; anything else on the PR is left alone. Names compare
 * case-insensitively, as GitHub does. With `removeUnmatched: false`, nothing
 * is removed.
 */
export function planLabels(matches, repoLabels, prLabels, { removeUnmatched = true } = {}) {
  const key = (name) => name.toLowerCase();
  const inRepo = new Map(repoLabels.map((l) => [key(l.name), l]));
  const onPr = new Map(prLabels.map((l) => [key(l.name), l.name]));
  const plan = { create: [], update: [], add: [], remove: [] };
  for (const { label, files } of matches) {
    if (files.length) {
      const current = inRepo.get(key(label.name));
      if (!current) plan.create.push(label);
      else if (
        current.color?.toLowerCase() !== label.color.toLowerCase() ||
        (current.description ?? '') !== (label.description ?? '')
      )
        plan.update.push(label);
      if (!onPr.has(key(label.name))) plan.add.push(label.name);
    } else if (removeUnmatched && onPr.has(key(label.name))) {
      plan.remove.push(onPr.get(key(label.name))); // the PR's spelling, for the DELETE URL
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
