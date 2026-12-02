---
name: pr-review
description: Review the current branch's changes (or a specified PR) for correctness, architecture conformance, and repo conventions. Produces grounded, actionable findings ranked by severity. Enforces this repo's dependency direction, ESM rules, platform-agnostic constraints, and test expectations, including e2e coverage. Given a PR number or URL it runs end to end ("/pr-review 178"): verifies findings against the real PR head, posts ONE GitHub review with severity-tagged inline comments, then posts the review summary to the team's Slack channel (threaded under the PR request when one exists). Use `--dry-run` to only print.
---

# PR Review

> ⚠️ **Write skill in PR mode — it posts to external, shared systems.** Given a PR number it
> posts one GitHub review (`COMMENT` only — never approve/request-changes) and one Slack
> message. Invoking it *with a PR number* is itself your explicit go-ahead to post; there is
> no second confirmation prompt. To avoid posting: use `--dry-run` (prints both payloads),
> `--no-slack` (GitHub only), or local mode (no PR number — prints the report, posts
> nothing). It never posts twice for the same head SHA and never @-mentions anyone.

Review the changes on the current branch (or a specified PR) and produce a focused, severity-ranked set of findings a maintainer can act on. Every finding must point to a specific file and line and explain the concrete consequence — no vague style nits, no invented problems.

## Arguments

- `$ARGUMENTS` — Optional.
  - **A PR number or URL** (e.g. `178`, or `https://github.com/forcedotcom/salesforce-metadata-visualizer/pull/178`): **PR mode.** Review that PR, then post the GitHub review (Step 5) and the Slack summary (Step 6) automatically. Typing the command with a PR is the request to post; no further confirmation is asked.
  - **Nothing, or a base branch** (e.g. `main`, the default): **local mode.** Review the current branch against its base and print the report. Nothing is posted.
  - `--dry-run` (PR mode): do everything except posting; print the GitHub review payload and the Slack message instead.
  - `--no-slack` (PR mode): post the GitHub review only.
  - `--repo <owner/name>`: only when the PR is not in this repo (default: this repo's `origin`).

PR mode is the on-demand version of what the hosted Warden Lite bot does automatically; it is not a bot and only runs when invoked.

## Workflow

### Step 1: Establish the Change Set

- **Local branch (default):** diff the current branch against its base.

  ```bash
  git branch --show-current
  git merge-base HEAD <base>           # <base> = $ARGUMENTS or main
  git diff <merge-base>..HEAD
  git log <merge-base>..HEAD --oneline
  ```

- **Specified PR:** if `$ARGUMENTS` is a PR number/URL and `gh` is available:

  ```bash
  gh pr view <number> --json number,title,author,url,headRefOid,baseRefName,isDraft,state,body,changedFiles
  gh pr diff <number>
  gh api repos/<owner>/<repo>/pulls/<number>/files --paginate   # file list; also gives the diff lines inline comments may use
  gh pr checks <number>
  ```

  Record the **head SHA** (`headRefOid`): the review is pinned to it, and verification in Step 3 happens at it. If the PR is `CLOSED` or `MERGED`, stop and say so; do not review or post. A draft PR is reviewed normally, and the Slack message says "draft". Note stacked PRs (base is not `main`) and unfilled template placeholders in the body.

  **Work item check:** the title should carry `W-` + 7 or more digits and the body the `@W-…@` marker (PR Title Validation enforces both). If missing, that is a 🟡 finding. If present, read the item with the `gus-wi` skill's read path when GUS is authenticated, and note (not block on) a work item with no acceptance criteria. Skip silently if GUS is not reachable.

Read the **full diff** plus any changed source file in its entirety when the diff is ambiguous. Reviewing only the hunk is how real bugs get missed — read enough surrounding code to judge correctness.

### Step 2: Review Across These Dimensions

Evaluate the change against each dimension. Skip a dimension only if nothing in the diff touches it.

**1. Correctness & Logic**

- Bugs, off-by-one, null/undefined handling, incorrect conditionals, broken control flow.
- Error handling: does it follow the repo's patterns? `core-sdk`/`framework` use the error-first return pattern and `PluginError` via `ErrorBuilder` — exceptions should not leak across the web-adapter API boundary (`{ result, error }` / `{ bundle, error }`).
- Async correctness: unhandled promises, missing `await`, race conditions. Note that `getPluginData()` has a single-flight guard — concurrent callers should respect it.
- Per-invocation error isolation: web-adapter callers must thread `invocationId` through `visualize()`; flag concurrent code that registers an unfiltered listener.

**2. Architecture & Dependency Direction** (this repo enforces these — violations are high severity)

- Dependency direction is strictly `core-sdk <- framework <- vscode-ext / web-adapter`. Flag any import that violates it (e.g., `core-sdk` importing from `framework`). Architecture tests enforce this — a violation will break CI.
- Platform-agnostic code (`core-sdk`, `framework`) must **not** import `vscode` or Node `fs` directly. Flag any such import.
- Host-plugin communication must go through the message-passing layer (`HostCommunicationUtils`, `WebviewMessageType`), not global-scope injection. Flag direct global data injection.
- New cross-package coupling that bypasses the defined interfaces (`IVisualizationPlugin`, `IMetadataParser`, `IPlatformContext`).

**3. Repo Conventions**

- **ESM:** both repos are `"type": "module"`. Imports must use `.js` extensions; code must use `import`/`export`, never `require()`/`module.exports`. Flag CommonJS.
- **License header:** every new source file needs the BSD 3-Clause header. Flag missing headers on new files.
- Plugin IDs must match folder names (plugins repo).
- Naming, file placement, and structure should match neighbors.

**4. Tests**

- Does new behavior have tests? Bug fixes should include a regression test.
- Are existing tests updated to match changed behavior (not just deleted/skipped to pass)?
- Flag snapshot updates that mask a real behavior change.
- Reference the suites: `npm test`, per-package `test:core-sdk`/`test:framework`/`test:visualizer`/`test:web`; `npm run test:e2e:web` (web-engine seam; build core-sdk, framework, then web first); `npm run test:e2e:vscode` (VS Code extension e2e; opens a window locally, build the extension first).

**E2E applicability** — decide per changed path whether an e2e test is expected, and check it exists:

| Changed paths                                                                                                                                                   | E2E expected?                               | Where                                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Web-adapter public API / result shapes: `visualizer-web-adapter/src/WebVisualizationEngine.ts`, `src/types/**`                                                  | Jest; e2e if the bundle/iframe sees it      | `WebVisualizationEngine.test.ts`; `bundle-roundtrip.e2e.ts`                                  |
| Web-adapter bundle assembly / iframe bootstrap / asset inlining: `src/internal/assetInliner.ts`, `htmlPipeline.ts`, `constants.ts` (`BROWSER_IFRAME_BOOTSTRAP`) | Yes                                         | `packages/e2e/web-adapter/specs/bundle-roundtrip.e2e.ts`                                     |
| core-sdk `src/sdk/webviewMessageTypes.ts`, `src/sdk/utils/HostCommunicationUtils.ts` (message types, trust guard)                                               | Yes                                         | `bundle-roundtrip.e2e.ts` plus unit tests                                                    |
| core-sdk vibe-edit UI: `packages/core-sdk/src/sdk/hooks/vibe-edit/**`                                                                                           | Yes, if `SUBMIT_EDIT` changes               | `bundle-roundtrip.e2e.ts` (vibe-edit tests) plus unit tests                                  |
| VS Code commands, menus, settings, activation, `contributes`: `visualizer-vscode-ext/package.json`, `src/activation/**`, `registerCommands.ts`                  | Yes                                         | `packages/e2e/vscode/specs/` (`entry-points.e2e.ts`, `activation.e2e.ts`)                    |
| VS Code engine / webview host: `VSCodeVisualizationEngine.ts`, `src/visualization/webview/**`                                                                   | At least Jest; VS Code lane if user-visible | Jest (`__tests__/`); `packages/e2e/vscode/specs/host-contract.e2e.ts` / `payload-api.e2e.ts` |
| Framework internals with no behavior change, refactors, docs, CI-only                                                                                           | Not required                                | Say so explicitly in the report                                                              |

E2E severity:

- Behavior change at one of these seams with no e2e test → 🟡.
- Public shape or message type changed (`contract:consumer-shapes-changed`) and no test updated → 🔴.
- New or changed web-engine e2e tests must be added to the numbered list in `packages/e2e/web-adapter/README.md`.
- New or changed VS Code lane specs: update `packages/e2e/vscode/README.md`.
- A removed or weakened e2e test → 🔴 unless the PR justifies it.
- Edits under `packages/e2e/test-data/` → ask why. A fixture edit can hide contract drift.
- Assertions that only check data the harness built itself don't count as coverage (e.g., the envelope from `parsedResponse()` in `packages/e2e/web-adapter/helpers/engine-harness.ts`). `test.skip` / `test.fixme` don't count either.

**5. Security & Robustness**

- Input validation at boundaries (web-adapter HTTP routes, message handlers).
- The `onDataUpdate` guard drops messages whose `event.source` isn't `window.parent`/`null` — flag changes that weaken this forged-message protection.
- No secrets, tokens, or credentials committed.
- Resource cleanup: `dispose()` paths, listener unsubscribe, no leaks. Remember the framework owns its `ErrorManager` — adapters must not call `getErrorManager().dispose()` directly.

**6. Performance**

- Only flag performance issues with a real, demonstrable impact (e.g., work in a hot path, redundant parsing, unbounded growth). Don't speculate.

### Step 3: Verify Findings Before Reporting

In PR mode, verify at the PR's real head, not the local checkout: `git fetch origin pull/<number>/head:pr<number>` and read files with `git show pr<number>:<path>` (or a scratch worktree; never switch the user's working branch). Run the checks that can **clear** risk as well as find it, and report them under "Verified OK": CI status (`gh pr checks`), leftover references to removed names (`rg` at the head), and for dependency changes a `package-lock.json` diff plus `npm ci --dry-run --ignore-scripts`. Drop findings that are pre-existing (`git show <base>:<file>`), speculative, or contradicted by the code, and say which you dropped.

For each candidate finding, confirm it against the actual code before including it. Prefer false negatives over false positives — a review full of wrong nits trains the team to ignore reviews. If you are not confident a finding is real, either verify it by reading more code or label it explicitly as a question ("Worth confirming:") rather than an assertion.

### Step 4: Report

Group findings by severity. For each: **file:line**, what's wrong, why it matters, and a concrete suggested fix.

```markdown
## PR Review: <branch or PR>

**Summary:** <1-2 sentences: what the change does and overall assessment>

**E2E:** <needed? yes/no + why> · <present? spec + test names> · <test:e2e:web result, if run>

### 🔴 Blocking (must fix before merge)

- **`packages/core-sdk/src/foo.ts:42`** — <issue>. <consequence>. Suggest: <fix>.

### 🟡 Should fix (important but not blocking)

- ...

### 🔵 Nits / suggestions (optional)

- ...

### ✅ Looks good

- <notable things done well — be brief and genuine, skip if nothing stands out>
```

Rules:

- If there are no blocking issues, say so clearly at the top.
- An empty severity section should be omitted, not padded.
- Never invent issues to fill a section. A clean diff gets a short, honest "no blocking issues" review.
- Don't re-report the same root cause at multiple call sites — state it once and list the locations.

### Step 5: Post the GitHub Review (PR mode only)

Skipped in local mode and with `--dry-run` (print the payload instead).

**Zero findings: do not post a GitHub review.** If no finding survived Step 3 (nothing at any severity, including nits), an empty "looks fine" review is noise on the PR and adds a notification for the author. Skip this step, go straight to Step 6, and let the Slack message carry the clean result (Verdict, Verified OK, work item). The Slack message then has no review link line. A review with only 🔵 nits is still posted.

Otherwise, post **one** review, not a stream of comments, pinned to the head SHA from Step 1:

1. Map each finding to a line **inside the PR diff** (new side, or `side: "LEFT"` for removed lines). A finding on a file or line the PR does not touch goes in the review body with the path named, not as an inline comment.
2. Severity mapping from the Step 4 report: "Blocking" → 🔴 High; "Should fix" → 🟠 Medium (a reproducible bug or regression on a plausible path) or 🟡 Low (hardening, missing note); "Nits" → 🔵. The Slack counts use the same four tags. Each inline comment starts with the severity tag (`🔴 **High: <claim>.**`, `🟠 Medium`, `🟡 Low`, `🔵 Nit`), then the concrete failure scenario, then a suggested fix. Mark findings you reproduced, and say "I did not check X" for ones you did not.
3. Body: the severity legend, the **Verified OK ✅** list from Step 3, the E2E line from Step 4, then "Findings are inline below." End with: `Automated, AI-assisted review. Please verify findings before acting on them.`
4. Build the JSON with `jq -n` (never hand-quoted strings) and post it:

   ```bash
   gh api repos/<owner>/<repo>/pulls/<number>/reviews --method POST --input review.json
   ```

   with `commit_id` = the head SHA, `event` = `"COMMENT"` (never `APPROVE` or `REQUEST_CHANGES`; approval is a human call), `body`, and `comments[]`. On `422 Path could not be resolved` or `Line could not be resolved`, move that comment into the body and retry once. If the PR head moved since Step 1 (`headRefOid` changed), the review is for a stale commit: re-fetch and re-verify before posting, or post it clearly labeled with the SHA it covers.
5. Keep the returned review URL (`html_url`) for Step 6. Do not post a second review for the same head SHA; a re-run on a new head is a new review.

### Step 6: Post the Slack Summary (PR mode only; skipped by `--no-slack` and `--dry-run`)

Channel: `#vizualisation-preview-prs` (ID `C0B9T227M0B`). Use the Slack tools (load them with ToolSearch if deferred).

1. **Find the request thread.** Search the channel's recent messages (`slack_read_channel`, or `slack_search_public` for the PR URL and `pull/<number>`) for the message that asked for this PR's review. If found, reply in that thread (`thread_ts` = its timestamp). If not, post one top-level message. Never post more than one Slack message per run.
2. **Message.** Short, no code, no secrets, nothing that is not already in the GitHub review:

   ```
   :robot_face: PR review for <PR URL|#<n> · <title>>  (<draft | ready>)
   • Verdict: <No blocking issues | N blocking issue(s)>   🔴 <a> · 🟠 <b> · 🟡 <c> · 🔵 <d>
   • Top finding: <one-line claim of the most severe finding, if any>
   • Verified OK: <CI result, dependency/leftover-reference result>
   • <Work item: W-xxxxxxx | Missing W- number in title/body>
   <link to the full GitHub review; omit this line when zero findings meant no review was posted>
   Automated, AI-assisted review. Please verify findings before acting on them.
   ```

   List at most the two most severe findings. The detail stays on GitHub.
3. **Tagging.** Do not @-mention anyone, including the PR author. Slack gets the summary; the author is notified by GitHub.
4. If the Slack call fails, do not retry in a loop. Print the exact message text and the review URL so the user can paste it, and report the failure plainly.

### Step 7: Report to the user

Return the GitHub review URL (or "no review posted: zero findings"), the Slack message link, a table of findings posted (severity, file:line), what was dropped and why, and anything not verified. In `--dry-run` or local mode, say explicitly that nothing was posted.

## Posting rules

- Post only in PR mode, only after Step 3 verification, and only once per head SHA.
- No findings means no GitHub review; Slack only.
- Never approve or request changes; `COMMENT` only.
- Never review or post on a closed or merged PR.
- A wrong inline comment on a colleague's PR costs trust: if you are not confident in a finding, label it "Worth confirming:" or leave it out.
