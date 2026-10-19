---
name: breaking-change-analysis
description: Locally-invoked, read-only detector for breaking changes to this monorepo's consumer contract — the shared contracts/interfaces, shared types, expected consumer payloads, and exported types of @salesforce/metadata-core-sdk, @salesforce/metadata-visualizer-core, and @salesforce/metadata-visualizer-web. Diffs the current branch's exported surface + documented behavior against the last published npm release, and statically checks that core-sdk/framework changes don't break the in-repo consumers (VS Code extension, web adapter) at HEAD. Static only — never builds and never runs branch scripts; the only npm calls are a data-only fetch of the published baseline. Classifies each finding as "sure breaking change", "suspected breaking change", or "low risk". Analysis-only and fast — it never edits docs, never creates or pushes a PR, never runs other skills. When an open PR exists for the branch and its head matches local HEAD (all commits pushed), it posts findings as inline review comments after a one-time confirm; otherwise (no PR, or unpushed commits) it prints the full report in chat. If a PR exists but local commits aren't pushed, it runs in local mode and suggests pushing as a follow-up. It surfaces raise-pr and update-documentation as optional follow-ups the developer can run separately, but never invokes them. Never edits code.
---

# Breaking-Change Analysis

Find changes on the current branch that could **break a downstream consumer** of the engine's published packages, classify each by risk, and flag them as inline comments on the branch's PR.

The engine (`forcedotcom/salesforce-metadata-visualizer`) ships `@salesforce/metadata-core-sdk`, `@salesforce/metadata-visualizer-core` (framework), and `@salesforce/metadata-visualizer-web` (web adapter) to teams we do **not** own. Consumers depend on us; we never depend on them. A change to the engine must not silently break them at the seam where our output meets their input.

**Read-only, analysis-only.** This skill emits a verdict and (when a PR exists) PR comments. It never edits source, never edits docs, never resolves its own finding, never creates a PR, never pushes, never runs other skills, never un-drafts a PR, never marks a PR ready.

**Static only — never execute branch code.** The branch's `package.json` scripts, shell scripts, and hooks are controlled by whoever wrote the branch. Running them runs their code under your account. So this skill **never** runs `npm run`, `npm install`, `node`, `npx`, `tsc`, any script from the repo, or anything that triggers git hooks. The only npm calls allowed are the Step 3 baseline fetch (`npm view` + `npm pack --ignore-scripts` of a **published registry release** only — never local code, a path, or a git/GitHub source, even if merged to `main` — run in a temp dir outside the repo) — that downloads data and runs nothing from the branch. Everything else is read-only `git` (`diff`, `show`, `merge-base`, `rev-parse`), `rg`, and file reads. Report "no static break detected", never "build verified".

**Analysis and nothing else — never runs other skills.** The analysis (Steps 2–8) is the whole job. This skill does **not** run `update-documentation`, does **not** create a PR, does **not** run `pr-description`. Those are separate skills; where they'd help, Step 9 names them as follow-ups the developer can run — it never invokes them. Dropping that orchestration is what keeps a run fast.

**Two modes, auto-selected by whether a PR exists and is up to date** (decided in Step 1):

- **No open PR, or local commits not yet pushed to it → local mode.** Print the Step 9 report in chat. Create nothing, edit nothing.
- **Open PR whose head = local `HEAD` → PR mode.** Print the Step 9 report, then **ask once** before Step 10 posts inline review comments + the breaking-change body region. Posting is public and runs under your `gh` identity. If the developer declines, stop after the chat report.

**Read the contract map first — don't explore to rediscover the repo.** [`references/repo-contract-map.md`](references/repo-contract-map.md) is the knowledge base: how the repo functions, exactly which source files hold each package's exported surface, where every watch-list symbol is defined, and how each consumer seam uses us. Read it once at the start and go **straight** to the named files. Do NOT grep/roam the tree to figure out structure, where a symbol lives, or how a consumer uses it — that's what makes runs slow. Only fall back to searching when the diff touches a path the map doesn't cover, and when it does, **don't edit the map** — this skill never modifies tracked files. Note the unmapped path and report it as a Step 9 follow-up so someone updates the map by hand.

**Breaking changes only — this is NOT a PR-review skill.** Comment on exactly one thing: a change that can break a downstream consumer through a documented seam. Never post anything else — no style, naming, correctness, performance, test-coverage, "consider…", or nit comments, even if you spot a real problem. If it can't break a consumer, it does not belong in this skill's output. If nothing breaks the contract, say so and stop. Do not manufacture findings to fill space. (A separate skill owns general review; do not do its job here.)

## Risk levels

Every finding gets exactly one label. These are the only three:

| Label                         | Emoji | Meaning                                                                                                                                         |
| ----------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sure breaking change**      | 🔴    | A documented consumer WILL break. Confirmed against the real baseline vs. head surface (or a downstream call site that clearly no longer fits). |
| **Suspected breaking change** | 🟡    | Might break depending on how the consumer uses it; or a behavior/semantic drift you cannot fully confirm. Surfaced for review.                  |
| **Low risk**                  | 🟢    | Additive/internal change with unchanged public shape, or a change whose break is only theoretical. Note only if worth mentioning.               |

Prefer false negatives to false positives — an advisory that cries wolf gets ignored. If you cannot confirm a "sure breaking change", downgrade it to "suspected breaking change" with the open question stated.

## What counts as the consumer contract

The user's scope — "contracts, shared types, expected consumer payloads, exported types to the consumer" — maps to these surfaces. A change is only breaking if it is reachable through one of them.

### The two external consumer seams

- **Codey Studio / App Studio — typed seam.** Hosts our HTML bundle in a sandboxed iframe and talks to it over `postMessage` using the `PluginDataResponse` envelope. Both sides are TypeScript; we own `PluginDataResponse` in `core-sdk` (Codey re-declares it). Breaks here are **shape** breaks in exported types and the bundle/round-trip contract. Codey goes through `@salesforce/metadata-visualizer-web`, a thin wrapper over the `@salesforce/metadata-visualizer-core` framework — so framework breaks propagate to the web adapter and then to Codey.
- **Agentforce Vibes (AFV) — untyped seam.** A VS Code extension consuming us cross-extension via `vscode.commands.executeCommand("sf.metadata.viz.getVisualizerInfo", filePath)`, returning `Promise<unknown>`. Stringly-addressed, untyped. AFV does `if (vizInfo)` only (truthiness) and reads no fields. Breaks here are **command-identity / contribution / truthiness** breaks, NOT field renames. Only in scope for changes to `packages/visualizer-vscode-ext`.

### Published packages and their documented surfaces

The contract = each package's README (the written promise) + its exported surface. Baseline side = the published `.d.ts`; head side = the `src/` barrel + `package.json` `exports` (never a local build). A symbol documented in a README is a promise; changing it is a candidate break. Purely internal changes (private members, non-exported helpers, tests, build config) are out of scope even if they look risky.

Every changed package dir routes to exactly one row — use this table, don't infer:

| Changed dir                       | npm name (baseline)                    | Head surface (read at `HEAD`)                                                | READMEs                                                       | Checks                                      | Consumer                               |
| --------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------- | -------------------------------------- |
| `packages/core-sdk`               | `@salesforce/metadata-core-sdk`        | `src/index.ts` + subpath `exports`                                           | `packages/core-sdk/README.md`, root `README.md`               | Steps 3–5, **+ Step 6** (in-repo consumers) | plugin authors + platform hosts        |
| `packages/framework`              | `@salesforce/metadata-visualizer-core` | `src/index.ts` + `./abstractions`                                            | `packages/framework/README.md`, root `README.md`              | Steps 3–5, **+ Step 6** (in-repo consumers) | platform adapters                      |
| `packages/visualizer-web-adapter` | `@salesforce/metadata-visualizer-web`  | `src/index.ts`                                                               | `packages/visualizer-web-adapter/README.md`, root `README.md` | Steps 3–5                                   | HTTP/browser host (viz-service, Codey) |
| `packages/visualizer-vscode-ext`  | — not published, no npm baseline       | `src/activation/registerCommands.ts` + `package.json` `contributes.commands` | —                                                             | **Step 7** (AFV command seam) only          | Agentforce Vibes                       |

If both `visualizer-web-adapter` and `visualizer-vscode-ext` changed, run **both** rows — they are independent checks. Never compare one package's head surface against another package's baseline.

### Seeded watch-list (always check these when their package is in the diff)

These are the load-bearing surfaces a consumer relies on most — a change to any of them is a candidate break by default, so verify them explicitly whenever their package appears in the change set. This list is carried forward across runs so a known-fragile surface is never silently missed. When a new cross-boundary symbol is added, extend it by hand in the same PR — this skill only reports the gap as a follow-up, never edits it.

- **core-sdk (typed seam):** `PluginDataResponse` / `PluginDataContext` / `WebviewMessage` (the postMessage envelope), `WebviewMessageType` / `VALID_MESSAGE_TYPES`, `IVisualizationPlugin` / `IMetadataParser` / `MetadataPluginInfo`, `IPlatformContext` / `IFileSystem` / `ILogger` / `ITelemetry`, `getPluginData` / `onDataUpdate` (`HostCommunicationUtils`), the `/design-system`, `/constants`, `/components`, `/vibe-edit` subpath exports.
- **framework:** `PluginManager`, `VisualizationEngine` (+ the `invocationId` threading on `visualize`), `HtmlVizGenerator`, `ErrorManager` and its result types.
- **web adapter:** the five `WebVisualizationEngine` methods (`getPlugin`, `visualizeMetadata`, `getParsedMetadata`, `getUpdatedParsedMetadata`, `dispose`) + `createWebVisualizationEngine`; `HttpAsset`, `PluginInfo`, `VisualizeOutcome`, `PluginDataUpdateMessage<T>`, `WebAdapterOptions`.
- **vscode-ext (AFV untyped seam):** the command identities `sf.metadata.viz.getVisualizerInfo` and `sf.metadata.viz.showVisualizer`, their `contributes.commands` registration, and the single-string-arg calling convention.

### E2E harness, specs and shared code

E2E lives in `packages/e2e` (private workspace `@salesforce/metadata-visualizer-e2e`, never published). Layout: `web-adapter/` (`helpers/`, `specs/`, `playwright.config.ts`), `test-data/` (shared sfdx fixtures), `vscode/` (`helpers/`, `specs/`, `probe-ext/`, `playwright.config.ts`: the extension in a real VS Code), `shared/` (cases, selectors and the error gate shared by both lanes). See `packages/e2e/README.md`, `packages/e2e/web-adapter/README.md` and `packages/e2e/vscode/README.md`.

The suite drives the real `WebVisualizationEngine` bundle and the postMessage contract. So its baselines encode the expected consumer payload. Treat these paths as part of the contract surface (same paths the `e2e:tests-changed` label uses in `.github/labels.mjs`):

- `packages/e2e/web-adapter/helpers/**`
- `packages/e2e/web-adapter/specs/**`
- `packages/e2e/web-adapter/playwright.config.ts`
- `packages/e2e/vscode/specs/**`
- `packages/e2e/vscode/helpers/**`
- `packages/e2e/vscode/setup/**`
- `packages/e2e/vscode/unit/**`
- `packages/e2e/vscode/probe-ext/*.cjs`
- `packages/e2e/shared/**`
- `packages/e2e/test-data/**`

An edit here can mask contract drift. Flag it:

- A fixture, spec or helper edit that changes the **shape or values a consumer would receive** (a renamed/removed field, a narrowed type, a changed message envelope, a loosened assertion, a changed bootstrap/host postMessage handshake) is a candidate break. Classify it on the same scale, anchored to the e2e file. Cross-check it against the head surface of the package it exercises.
- An edit that only adds coverage, renames a test, or adjusts an internal-only helper is **not** a break.
- A fixture-only or harness-only PR with no `packages/*` source change is still analyzed. Do not stop early.

## Workflow

### Step 0 — Establish inputs and the change set

- Base branch: `main` (or a value the developer supplied).
- Head: current branch `HEAD`.
- Change set:
  ```bash
  BASE=main
  MB="$(git merge-base HEAD "$BASE")"
  git --no-pager diff "$MB"..HEAD --stat
  git --no-pager diff "$MB"..HEAD
  git status --porcelain=v1                     # only to detect uncommitted work — never analyzed
  ```
  **Committed changes only, in both modes.** Staged and unstaged edits are never analyzed. If `git status` shows any, say so at the top of the report: "Uncommitted changes not analyzed — commit them and re-run." Never report "no breaking changes" without that note when the tree is dirty.
- Map each changed path to a package using the routing table in "Published packages and their documented surfaces". Also collect changes under the e2e paths listed in "E2E harness, specs and shared code" (the `web-adapter/`, `vscode/`, `shared/` and `test-data/` entries). If **no** file under `packages/core-sdk`, `packages/framework`, `packages/visualizer-web-adapter`, or `packages/visualizer-vscode-ext` changed **and** no e2e path above changed, there is no consumer-facing surface to break — report **no breaking changes** and stop. If only e2e paths changed, analyze them as described in "E2E harness, specs and shared code".
- **Do NOT run `update-documentation`.** This skill treats the READMEs as the written contract (Step 2) but reads them **as-is** — it never edits docs and never dispatches a doc subagent (that's the slow path we cut). If a README looks out of sync with the branch's code, don't fix it here: an already-stale documented promise is itself worth flagging, and refreshing the docs is a follow-up you name in Step 9 (`update-documentation`).

### Step 1 — Detect the mode (no PR creation)

Find an **open** PR whose head is the current branch, and check whether it points at the same commit as local `HEAD`:

```bash
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
PR_NUMBER="$(gh pr list --head "$BRANCH" --state open --json number --jq '.[0].number // empty')"
LOCAL_SHA="$(git rev-parse HEAD)"
PR_SHA=""
[ -n "$PR_NUMBER" ] && PR_SHA="$(gh pr view "$PR_NUMBER" --json headRefOid --jq .headRefOid)"
```

- **PR exists and `PR_SHA` = `LOCAL_SHA`** (every local commit is pushed) → **PR mode.** Record `PR_NUMBER` and go to Step 2. Findings post to the PR in Step 10, after a one-time confirm.
- **PR exists but `PR_SHA` ≠ `LOCAL_SHA`** (local commits not pushed, or the PR has commits you haven't pulled) → **local mode.** Analyze local `HEAD` and print the report in chat only. Say at the top: "PR #<n> exists but its head (`<PR_SHA short>`) ≠ local HEAD (`<LOCAL_SHA short>`) — ran in local mode, nothing posted." Never push, and never post findings computed on commits the PR doesn't have. Pushing is a Step 9 follow-up for the developer.
- **No PR** → **local mode.** Go to Step 2 and print the Step 9 report in chat. Do **not** ask about, create, or push a PR; do **not** run `pr-description`. Raising a PR is a follow-up the developer can take with the **`raise-pr`** skill — name it in Step 9, don't do it here.

Never create a PR and never change an existing PR's review state.

### Step 2 — Read the written contract

For each changed package, read its README (table above) + root `README.md`. Build the list of documented, exported symbols — the promises a consumer relies on. Use the [contract map](references/repo-contract-map.md) to jump straight to the surface-source file and each watch-list symbol's home — don't search for them.

**On a large diff, offload this readback to a subagent** to keep the main analysis context clean. Dispatch one read-only `Explore` subagent (never one with shell access: this skill is static-only) whose sole job is to read the changed packages' READMEs + the root README and return a compact list of documented exported symbols per package (name, kind, and the one-line promise) — nothing else. Analyze that returned list; don't pull the full README text into the main context. Skip the subagent for a small, single-package diff where reading inline is cheaper.

### Step 3 — Fetch the published npm baseline (immutable)

The baseline is the last published release on npm, fetched ephemerally — never a repo file a PR author could overwrite. For each _published_ changed package:

**`npm pack` only ever fetches a published release from the public npm registry.** Never point it at local code or a git source — not the working tree, not `.` or any path, not `file:`, `git+…`, `github:…`, or a tarball URL, not a commit on `main`. Merged-but-unpublished code is not a baseline. Enforce it:

- `PKG` must be one of the three published names below — nothing else.
- The version must come from `npm view` and be a plain semver string (`1.2.3` or `1.2.3-beta.1`). Anything else → SKIP.
- Pin `--registry https://registry.npmjs.org/` on both calls.
- Run from a temp dir **outside the repo** so no repo `.npmrc`, `package.json`, script, or hook is picked up.

```bash
REGISTRY="https://registry.npmjs.org/"
for PKG in <changed published packages>; do
  case "$PKG" in
    @salesforce/metadata-core-sdk|@salesforce/metadata-visualizer-core|@salesforce/metadata-visualizer-web) ;;
    *) echo "not a published package: $PKG — SKIP"; continue ;;
  esac
  BASELINE_DIR="$(mktemp -d)"
  LATEST="$( cd "$BASELINE_DIR" && npm view "$PKG" version --registry "$REGISTRY" 2>/dev/null || true )"
  if ! printf '%s' "$LATEST" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$'; then
    echo "no published baseline for $PKG — SKIP"
    continue
  fi
  if ! ( cd "$BASELINE_DIR" && npm pack "$PKG@$LATEST" --registry "$REGISTRY" --ignore-scripts >/dev/null 2>&1 && tar -xzf ./*.tgz ) \
     || [ ! -d "$BASELINE_DIR/package/dist" ]; then
    echo "baseline fetch failed for $PKG@$LATEST — SKIP"
    continue
  fi
  # Baseline .d.ts under $BASELINE_DIR/package/dist/*.d.ts; baseline README at $BASELINE_DIR/package/README.md
done
```

- No published `@latest` (first release, or npm offline), or the fetch/extract fails → **SKIP that package**, report it as skipped, don't fail, don't guess. Absence of a baseline is not a break.
- **Head surface = source, not a build.** Never build. Don't trust local `dist/` either — it may be stale or built from another branch. Read the exported surface from `HEAD` source: the package's `src/index.ts` barrel (+ what it re-exports) and `package.json` `exports` for subpaths — see the [contract map](references/repo-contract-map.md). Compare that against the baseline `.d.ts`.

### Step 4 — Classify structural changes (type-visible)

Compare baseline `.d.ts` vs. head source surface, symbol by symbol, restricted to the documented surface. Reason about assignability in both directions at the seam: **forward** = old consumer value still valid under the new type (input position); **reverse** = new value still valid under the old type (output position).

- **Sure breaking change** — a documented exported symbol is removed/renamed; a **required** field/param added to a consumed (input) type; a field/param type narrowed; a return/output type gains a required field or narrows; a class loses a public method or narrows a constructor param; a function's arity grows by a required param. (Forward-fail on input, or reverse-fail on output.)
- **Suspected breaking change** — reverse-only fail / widening in output position, or a change whose break depends on consumer usage: a new **optional** field on an output type; an output union widened (consumer's exhaustive `switch` may miss a case); a default value changed.
- **Low risk** — additive new export; internal/private change with unchanged public shape + ctor (nominal brand aside); doc-only; identical surface.

Don't false-positive on structurally-identical classes: compare **public instance shape + statics + constructor params**, treating nominal brands as stripped. A refactor that keeps public shape and ctor is low risk.

### Step 5 — Classify semantic drift (type-invisible)

Types can pass while behavior breaks. Reason over the diff for changes in **how** the engine uses unchanged platform/consumer methods and the values it produces — these never appear in a `.d.ts` diff. A drift finding is valid only if a README/JSDoc/contract doc actually **documents a promise** the change contradicts; if the docs are silent, mark it a **suspected breaking change** with an explicit "promise undocumented" caveat. Look for:

- **Argument values/semantics** passed to unchanged host methods (e.g. an absolute path where the doc promises workspace-relative).
- **Path conventions** — separator (`/` vs `\`), anchoring, trailing-slash.
- **Glob dialect** — README promises `findFiles` patterns are minimatch, POSIX separators, anchored at workspace root; a change to dialect/anchoring is drift.
- **Encoding** — UTF-8 vs other; BOM; string vs Buffer at a documented boundary.
- **Call order / lifecycle** — `initialize()` before use, `dispose()` contracts, `getPluginData()` single-flight guard, `onDataUpdate` source-origin guard, per-invocation `invocationId` threading.
- **Message/envelope population** — a field still typed the same but now populated differently or no longer populated (e.g. `PLUGIN_DATA_RESPONSE` dropping a documented field; `selectableNodes` leaking to the VS Code seam).
- **Default/config behavior** the README documents (e.g. web adapter not honoring `defaultEnabled`).

### Step 6 — Evaluate the in-repo consumers (does core/framework break the extension?)

This is **HEAD-vs-HEAD, inside the repo**. Dependency direction: `core-sdk ← framework ← visualizer-vscode-ext / visualizer-web-adapter`. A change to `core-sdk` or `framework` that its in-repo downstream doesn't adapt to is a break shipped in the **same PR**. Trigger whenever the diff touches `packages/core-sdk` or `packages/framework`.

1. **Check downstream call sites statically** — no compile, no typecheck. For each changed core/framework export, find every downstream use:
   ```bash
   rg -n "<changedSymbol>" packages/visualizer-vscode-ext/src packages/visualizer-web-adapter/src
   ```
   Read each hit against the new signature. A call site that clearly no longer fits (uses a removed/renamed symbol, misses a new required arg/field, passes a now-narrowed type) ⇒ **sure breaking change**. Capture the file:line — that's exactly where the extension must change. If fit depends on inference you can't resolve by reading, mark it **suspected**.
2. **Reason over the diff** for the type-invisible cases (Step 5 applied internally): a core/framework symbol whose behavior (not signature) changed while the extension still calls it the old way; an envelope field the extension constructs/reads that's now populated differently; a lifecycle/order change; a new required plugin-contract field the extension's platform context doesn't supply.
3. **Confirm the extension didn't already adapt** — only flag if the diff shows the core/framework change **without** the matching downstream edit. If the same PR already updates the usage, it's not a finding.

For in-repo findings, anchor the inline comment at the **downstream site that is now stale/broken** (the stale call site). If the required call is entirely absent, anchor at the core/framework change and state what the extension must add. Note that the fix belongs in the **same PR**.

### Step 7 — Evaluate the AFV / VS Code seam (no npm baseline)

- **Sure breaking change** if a consumed command's **identity** changes — `sf.metadata.viz.getVisualizerInfo` / `sf.metadata.viz.showVisualizer` renamed or de-registered; `showVisualizer` removed from `contributes.commands`; the single-string-arg calling convention changes; or `getVisualizerInfo` stops returning truthy for a visualizable file / falsy for a non-visualizable one.
- **Not a break** (do not report): renaming/reshaping _fields_ on the object `getVisualizerInfo` returns — AFV reads no fields, only truthiness.

### Step 8 — Verify before reporting

For every candidate, confirm it against the real baseline vs. head surface — read the baseline `.d.ts` and the head source, not just the diff hunk. If you can't confirm a break is real, downgrade or drop it.

### Step 9 — Report

Group by risk, most severe first. Every finding cites the package, symbol, seam, and concrete consumer consequence. Omit empty sections. Zero sure + zero suspected → emit only the clean summary.

```markdown
## 🔍 Breaking-Change Analysis

**Baseline:** <pkg>@<version> (npm @latest) · **Head:** <branch>@<short-sha>
**Packages analyzed:** <list> · **Skipped (no npm baseline):** <list or "none">
**Uncommitted changes:** <none | ⚠️ not analyzed — commit them and re-run>
**In-repo consumer check (static, core/framework → ext/web-adapter):** <✅ no static break detected | 🔴 stale call sites — see findings | n/a>

**Verdict:** <🔴 Sure breaking change found | 🟡 Suspected breaking changes — review | ✅ No breaking changes>

**At-a-glance** (omit rows with no findings):

| Risk | Package › Symbol                                            | Seam        | What broke           |
| ---- | ----------------------------------------------------------- | ----------- | -------------------- |
| 🔴   | `@salesforce/metadata-core-sdk` › `PluginDataResponse`      | Codey typed | required field added |
| 🟡   | `@salesforce/metadata-visualizer-web` › `getParsedMetadata` | Codey typed | return union widened |

The details below expand each row; the table is the scannable index, the sections carry the reasoning + consumer impact.

### 🔴 Sure breaking change

- **`@salesforce/…` › `SymbolName`** (<Codey typed | AFV untyped | in-repo core/framework→ext> seam) — <what changed>. Baseline: `<old>` → Head: `<new>`. Consumer impact: <who breaks and how>. <For in-repo: name the stale downstream file:line; fix belongs in THIS PR.>

### 🟡 Suspected breaking change (review)

- **`…` › `Symbol`** — <widening / optional-add / semantic drift>. Why it might break: <condition>. <If undocumented: "Behavior is undocumented — confirm the promise before relying on it.">

### 🟢 Low risk (only if worth noting)

- **`…` › `Symbol`** — additive / internal refactor with unchanged public shape.

---

🤖 Claude Code generated
```

Rules:

- Breaking changes only. No correctness/style/test comments.
- No baseline ⇒ SKIP, never fail, never invent.
- One root cause stated once, with all affected symbols listed — don't repeat it per call site.
- Advisory, not a gate.

**Follow-ups (suggest, never run).** End the report with a short "Follow-ups" line naming only the steps that actually apply — the developer runs them, this skill never does:

- **No open PR** and they'd want these findings on a PR → run **`raise-pr`** to open one, then re-run this skill to post the findings inline.
- **PR exists but local HEAD isn't pushed** and they'd want these findings on the PR → push the local commits to PR #<n>, then re-run this skill to post the findings inline.
- **A README looked stale** while reading the contract (Step 2) → run **`update-documentation`** to refresh the docs of record.
- **The diff touched a path the contract map doesn't cover** → list each one as `contract map missing: <path> (<what it holds>)` so the developer can add it to [`references/repo-contract-map.md`](references/repo-contract-map.md) by hand.

Omit the line entirely if none applies. Don't nag.

### Step 10 — Post findings as inline PR comments (PR mode only)

PR mode only — requires a `PR_NUMBER` from Step 1. In local mode, stop after printing the Step 9 report in chat; do not run this step.

**Confirm first.** Before any `gh` write, ask once: "Post these findings to PR #<n>?" Comments post under the `gh` identity of whoever runs the skill. Post only on a yes; otherwise stop after the chat report.

The summary goes in the **PR description's breaking-change region**; individual findings go as **inline (line-anchored) review comments**. No top-level summary comment.

1. **Update the description's breaking-change region.** Read the current body (`gh pr view "$PR_NUMBER" --json body --jq .body`), replace the content between `<!-- breaking-change:start -->` … `<!-- breaking-change:end -->` with the Step 9 report (verdict + grouped list + `🤖 Claude Code generated`), and apply with `gh pr edit "$PR_NUMBER" --body-file "$BODY_FILE"`. Preserve everything outside those markers — the `pr-agent:desc` region (if present) is owned by the pr-description skill; never touch it. If the markers are absent, append an empty pair at the end first.

   **Scratch files stay out of the repo.** Stage every body/comment file with `mktemp` (absolute path under `$TMPDIR`, e.g. `BODY_FILE="$(mktemp)"`); `rm -f` it right after the edit succeeds. Never write `.pr<n>-body.md` or any scratch file into the working tree; leave no new untracked files.

2. **Post one inline review comment per finding** — sure + suspected only, never low risk. Anchor each to the file:line the change is on in the HEAD diff:

   ```bash
   HEAD_SHA="$(git rev-parse HEAD)"
   REPO="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
   CMT_FILE="$(mktemp)"          # out-of-repo scratch
   # …write the per-finding comment body to "$CMT_FILE"…
   gh api "repos/$REPO/pulls/$PR_NUMBER/comments" \
     -f body="$(cat "$CMT_FILE")" -f commit_id="$HEAD_SHA" \
     -f path="<file>" -F line=<n> -f side=RIGHT
   rm -f "$CMT_FILE"
   ```

   - For a **removed** export (line no longer in HEAD), anchor with `-f side=LEFT` on the base line where it lived, or the nearest HEAD line that uses/documents it (or the README line naming it) — never fabricate a line not in the diff, or the API call fails.
   - Each inline comment uses the format below and ends with `🤖 Claude Code generated`.

3. **Idempotent re-runs.** List existing inline comments (`gh api "repos/$REPO/pulls/$PR_NUMBER/comments" --paginate`), identified by the `🤖 Claude Code generated` footer and the stable finding key `<!-- bc:<pkg>:<symbol> -->`. Skip findings whose comment is unchanged; `PATCH .../pulls/comments/<id>` ones whose risk/detail changed; `DELETE .../pulls/comments/<id>` stale ones. Don't stack duplicates.

4. Verdict **✅ No breaking changes** → update the description region only, post no inline comments, delete any stale ones from prior runs.

5. Post **no other comments** — no top-level summary, no code-review nits. Inline breaking-change comments + the description region are the only annotations.

**Per-finding inline comment format:**

```markdown
<!-- bc:<package>:<symbol> -->

**🔴 Sure breaking change — `<symbol>`** (<Codey typed | AFV untyped | in-repo> seam)

<what changed>. Baseline `<pkg>@<version>`: `<old>` → Head: `<new>`.
Consumer impact: <who breaks and how>.

🤖 Claude Code generated
```

**Attribution is mandatory.** Every annotation this skill emits — each inline comment AND the description region — MUST end with `🤖 Claude Code generated` (the agent runs under the developer's `gh` identity, so the tag makes clear the content is machine-generated). Never omit it.
