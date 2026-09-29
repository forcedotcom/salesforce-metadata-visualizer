---
name: breaking-change-analysis
description: Locally-invoked, read-only detector for breaking changes to this monorepo's consumer contract — the shared contracts/interfaces, shared types, expected consumer payloads, and exported types of @salesforce/metadata-core-sdk, @salesforce/metadata-visualizer-core, and @salesforce/metadata-visualizer-web. Diffs the current branch's exported surface + documented behavior against the last published npm release, and verifies core-sdk/framework changes don't break the in-repo consumers (VS Code extension, web adapter) at HEAD. Classifies each finding as "sure breaking change", "suspected breaking change", or "low risk". Runs in two modes: a fast LOCAL mode that prints the full report in chat (no PR, no working-tree edits), and a PR mode that posts findings as inline review comments on the branch's PR. When a PR already exists it uses PR mode; when none exists it asks the developer whether to raise a PR (via .claude/skills/raise-pr/create-pr.sh + pr-description) or just run locally. Never edits code.
---

# Breaking-Change Analysis

Find changes on the current branch that could **break a downstream consumer** of the engine's published packages, classify each by risk, and flag them as inline comments on the branch's PR.

The engine (`forcedotcom/salesforce-metadata-visualizer`) ships `@salesforce/metadata-core-sdk`, `@salesforce/metadata-visualizer-core` (framework), and `@salesforce/metadata-visualizer-web` (web adapter) to teams we do **not** own. Consumers depend on us; we never depend on them. A change to the engine must not silently break them at the seam where our output meets their input.

**Read-only.** This skill emits a verdict and (in PR mode) PR comments. It never edits source, never resolves its own finding, never un-drafts a PR, never marks a PR ready. It does not create or push a PR unless the developer explicitly confirms in Step 1.

**Two modes.** The analysis (Steps 2–9) is identical in both; only how the verdict is delivered differs:

- **Local mode** — prints the full Step 9 report in chat. No PR, no inline comments, no working-tree edits. Skips the `update-documentation` and `pr-description` subagents entirely, so it's fast. Use this for a quick pre-PR check.
- **PR mode** — posts findings as inline review comments on the branch's PR and writes the summary into the PR description's breaking-change region (Step 10).

Mode selection (Step 1): an open PR for the branch → PR mode. No PR → ask the developer to pick raise-a-PR (→ PR mode) or run-locally (→ local mode).

**Read the contract map first — don't explore to rediscover the repo.** [`references/repo-contract-map.md`](references/repo-contract-map.md) is the knowledge base: how the repo functions, exactly which source files hold each package's exported surface, where every watch-list symbol is defined, and how each consumer seam uses us. Read it once at the start and go **straight** to the named files. Do NOT grep/roam the tree to figure out structure, where a symbol lives, or how a consumer uses it — that's what makes runs slow. Only fall back to searching when the diff touches a path the map doesn't cover, and when it does, **add that path to the map** in the same run so the next run is fast.

**Breaking changes only — this is NOT a PR-review skill.** Comment on exactly one thing: a change that can break a downstream consumer through a documented seam. Never post anything else — no style, naming, correctness, performance, test-coverage, "consider…", or nit comments, even if you spot a real problem. If it can't break a consumer, it does not belong in this skill's output. If nothing breaks the contract, say so and stop. Do not manufacture findings to fill space. (A separate skill owns general review; do not do its job here.)

## Risk levels

Every finding gets exactly one label. These are the only three:

| Label                         | Emoji | Meaning                                                                                                                           |
| ----------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Sure breaking change**      | 🔴    | A documented consumer WILL break. Confirmed against the real baseline vs. head surface (or a real downstream build/type failure). |
| **Suspected breaking change** | 🟡    | Might break depending on how the consumer uses it; or a behavior/semantic drift you cannot fully confirm. Surfaced for review.    |
| **Low risk**                  | 🟢    | Additive/internal change with unchanged public shape, or a change whose break is only theoretical. Note only if worth mentioning. |

Prefer false negatives to false positives — an advisory that cries wolf gets ignored. If you cannot confirm a "sure breaking change", downgrade it to "suspected breaking change" with the open question stated.

## What counts as the consumer contract

The user's scope — "contracts, shared types, expected consumer payloads, exported types to the consumer" — maps to these surfaces. A change is only breaking if it is reachable through one of them.

### The two external consumer seams

- **Codey Studio / App Studio — typed seam.** Hosts our HTML bundle in a sandboxed iframe and talks to it over `postMessage` using the `PluginDataResponse` envelope. Both sides are TypeScript; we own `PluginDataResponse` in `core-sdk` (Codey re-declares it). Breaks here are **shape** breaks in exported types and the bundle/round-trip contract. Codey goes through `@salesforce/metadata-visualizer-web`, a thin wrapper over the `@salesforce/metadata-visualizer-core` framework — so framework breaks propagate to the web adapter and then to Codey.
- **Agentforce Vibes (AFV) — untyped seam.** A VS Code extension consuming us cross-extension via `vscode.commands.executeCommand("sf.metadata.viz.getVisualizerInfo", filePath)`, returning `Promise<unknown>`. Stringly-addressed, untyped. AFV does `if (vizInfo)` only (truthiness) and reads no fields. Breaks here are **command-identity / contribution / truthiness** breaks, NOT field renames. Only in scope for changes to `packages/visualizer-vscode-ext`.

### Published packages and their documented surfaces

The contract = each package's README (the written promise) + its exported `.d.ts`. A symbol documented in a README is a promise; changing it is a candidate break. Purely internal changes (private members, non-exported helpers, tests, build config) are out of scope even if they look risky.

| Package (npm)                                       | Type entry                                                | READMEs                                                       | Consumer                               |
| --------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------- |
| `@salesforce/metadata-core-sdk`                     | `packages/core-sdk/dist/index.d.ts` (+ subpath exports)   | `packages/core-sdk/README.md`, root `README.md`               | plugin authors + platform hosts        |
| `@salesforce/metadata-visualizer-core` (framework)  | `packages/framework/dist/index.d.ts` (+ `./abstractions`) | `packages/framework/README.md`, root `README.md`              | platform adapters                      |
| `@salesforce/metadata-visualizer-web` (web adapter) | `packages/visualizer-web-adapter/dist/index.d.ts`         | `packages/visualizer-web-adapter/README.md`, root `README.md` | HTTP/browser host (viz-service, Codey) |

`salesforcedx-metadata-visualizer-vscode` is **not published to npm** — no baseline to diff. Its contract is the AFV untyped seam (command identity/contribution/arity), evaluated per the seam rules above, never against an npm `.d.ts`.

### Seeded watch-list (always check these when their package is in the diff)

These are the load-bearing surfaces a consumer relies on most — a change to any of them is a candidate break by default, so verify them explicitly whenever their package appears in the change set. This list is carried forward across runs so a known-fragile surface is never silently missed; extend it when a new cross-boundary symbol is added.

- **core-sdk (typed seam):** `PluginDataResponse` / `PluginDataContext` / `WebviewMessage` (the postMessage envelope), `WebviewMessageType` / `VALID_MESSAGE_TYPES`, `IVisualizationPlugin` / `IMetadataParser` / `MetadataPluginInfo`, `IPlatformContext` / `IFileSystem` / `ILogger` / `ITelemetry`, `getPluginData` / `onDataUpdate` (`HostCommunicationUtils`), the `/design-system`, `/constants`, `/components`, `/vibe-edit` subpath exports.
- **framework:** `PluginManager`, `VisualizationEngine` (+ the `invocationId` threading on `visualize`), `HtmlVizGenerator`, `ErrorManager` and its result types.
- **web adapter:** the five `WebVisualizationEngine` methods (`getPlugin`, `visualizeMetadata`, `getParsedMetadata`, `getUpdatedParsedMetadata`, `dispose`) + `createWebVisualizationEngine`; `HttpAsset`, `PluginInfo`, `VisualizeOutcome`, `PluginDataUpdateMessage<T>`, `WebAdapterOptions`.
- **vscode-ext (AFV untyped seam):** the command identities `sf.metadata.viz.getVisualizerInfo` and `sf.metadata.viz.showVisualizer`, their `contributes.commands` registration, and the single-string-arg calling convention.

### E2E test fixtures (in scope once they land)

E2E tests don't exist yet — they arrive in a later PR, not this one. When they do, treat a **shared e2e fixture that encodes the expected consumer payload/contract** (a golden `PluginDataResponse`, a canonical parsed-metadata output, a recorded postMessage round-trip) as part of the contract surface. A change to such a fixture is a signal, not noise:

- A fixture edit that changes the **shape or values a consumer would receive** (a renamed/removed field, a narrowed type, a changed message envelope) is a candidate break — classify it on the same scale, anchored to the fixture file.
- A fixture edit that only adds coverage, renames a test, or adjusts an internal-only helper is **not** a break.

Until the e2e suite exists, this is a no-op — there are no fixtures to diff. Once it does, include changed fixture paths in the Step 0 change set and analyze them here.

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
  ```
- Map each changed path to a package. If **no** file under `packages/core-sdk`, `packages/framework`, `packages/visualizer-web-adapter`, or `packages/visualizer-vscode-ext` changed, there is no consumer-facing surface to break — report **no breaking changes** and stop (still handle the "no PR" case in Step 1 if the developer wants the description generated, but there will be nothing to flag).
- **Run `update-documentation` first — PR mode only.** This skill treats the READMEs as the written contract (Step 2), so in PR mode they must reflect the branch's actual code before you read them. Dispatch a subagent (Agent tool) to invoke the **`update-documentation`** skill and **wait for it to finish** before continuing — it edits any stale/missing doc-of-record prose in the working tree (unstaged; it never commits). Then read the now-current READMEs as the promise. If `update-documentation` reports drift it couldn't resolve, note it and proceed; a documented promise that's already out of sync is itself worth flagging.
  - **In local mode, SKIP this step.** A quick local check must be fast and must not touch the working tree. Read the READMEs as-is, and if you notice a README that looks out of sync with the code, note "docs may be stale — run PR mode (or `update-documentation`) to refresh" rather than editing anything.
  - Mode isn't known until Step 1 resolves it. Do the change-set diff (above) now; defer the `update-documentation` dispatch until after Step 1 tells you the mode.

### Step 1 — Resolve the mode (PR vs local)

Find an **open** PR whose head is the current branch:

```bash
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
PR_NUMBER="$(gh pr list --head "$BRANCH" --state open --json number --jq '.[0].number // empty')"
```

- **PR exists** → **PR mode.** Record `PR_NUMBER`, run the `update-documentation` step deferred from Step 0, and go to Step 2. Findings post to the PR (Step 10).
- **No PR** → do NOT create one silently. Ask the developer to choose (use the AskUserQuestion tool, or ask plainly): _"No open PR for `<branch>`. Run the breaking-change analysis **locally** (print the report here), or **raise a PR** and post the findings on it?"_ Two options: **Run locally** and **Raise a PR** (default/recommend **Run locally** — it's faster and side-effect-free).
  - **Run locally** → **local mode.** Skip `update-documentation`. Run the analysis (Steps 2–9) and print the Step 9 report in chat only. Create no PR, post no comments, edit nothing. Skip Step 10 entirely.
  - **Raise a PR** → **PR mode.** Open the PR, kick off the description in the background, then continue:
    1. Create the PR (script prints the number on stdout; it reuses an open PR if one appears):
       ```bash
       PR_NUMBER="$(.claude/skills/raise-pr/create-pr.sh "$BASE")"
       ```
    2. Run the `update-documentation` step deferred from Step 0 (PR mode reads the READMEs as the refreshed contract).
    3. **Fill the description in a subagent — do NOT block on it.** Dispatch a subagent (Agent tool) to invoke the **`pr-description`** skill for this branch/PR, and proceed straight to Step 2 while it runs. It writes only the `<!-- pr-agent:desc:start -->…<!-- pr-agent:desc:end -->` region; you own only the `<!-- breaking-change:start -->…<!-- breaking-change:end -->` region. Because both edit the **same PR body**, you MUST let this subagent finish before you write your body region in Step 10 (two concurrent `gh pr edit` calls would clobber each other). Inline comments don't touch the body, so they can post anytime.
    4. Continue to Step 2 and run the analysis against the now-existing PR.

Don't change the PR's review state — the script opens a normal (ready) PR; leave its draft/ready state exactly as-is.

### Step 2 — Read the written contract

For each changed package, read its README (table above) + root `README.md`. Build the list of documented, exported symbols — the promises a consumer relies on. Use the [contract map](references/repo-contract-map.md) to jump straight to the surface-source file and each watch-list symbol's home — don't search for them.

**On a large diff, offload this readback to a subagent** to keep the main analysis context clean. Dispatch one `Explore` (or `general-purpose`) subagent whose sole job is to read the changed packages' READMEs + the root README and return a compact list of documented exported symbols per package (name, kind, and the one-line promise) — nothing else. Analyze that returned list; don't pull the full README text into the main context. Skip the subagent for a small, single-package diff where reading inline is cheaper.

### Step 3 — Fetch the published npm baseline (immutable)

The baseline is the last published release on npm, fetched ephemerally — never a repo file a PR author could overwrite. For each _published_ changed package:

```bash
PKG="@salesforce/metadata-core-sdk"      # repeat per changed published package
BASELINE_DIR="$(mktemp -d)"
LATEST="$(npm view "$PKG" version 2>/dev/null || true)"
if [ -z "$LATEST" ]; then echo "no published baseline for $PKG — SKIP"; fi
( cd "$BASELINE_DIR" && npm pack "$PKG@$LATEST" >/dev/null 2>&1 && tar -xzf ./*.tgz )
# Baseline .d.ts under $BASELINE_DIR/package/dist/*.d.ts; baseline README at $BASELINE_DIR/package/README.md
```

- No published `@latest` (first release, or npm offline) → **SKIP that package**, report it as skipped, don't fail, don't guess. Absence of a baseline is not a break.
- Build the local surface to compare: prefer built `packages/<pkg>/dist/*.d.ts`; if stale/missing, build only what's needed (`npm run build:core-sdk` / `build:framework` / `build:visualizer`) or read exported types from `src/`. State which source you used.

### Step 4 — Classify structural changes (type-visible)

Compare baseline `.d.ts` vs. local surface, symbol by symbol, restricted to the documented surface. Reason about assignability in both directions at the seam: **forward** = old consumer value still valid under the new type (input position); **reverse** = new value still valid under the old type (output position).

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

1. **Compile downstream against the branch's core/framework** — the deterministic signal:
   ```bash
   npm run typecheck            # all packages; or scope:
   npm run build:core-sdk && npm run build:framework && npm run build:visualizer
   ```
   A downstream type/build error is concrete proof a required adaptation is missing ⇒ **sure breaking change**. Capture the failing file:line + compiler message — that's exactly where the extension must change.
2. **Reason over the diff** for the type-invisible cases the compiler misses (Step 5 applied internally): a core/framework symbol whose behavior (not signature) changed while the extension still calls it the old way; an envelope field the extension constructs/reads that's now populated differently; a lifecycle/order change; a new required plugin-contract field the extension's platform context doesn't supply.
3. **Confirm the extension didn't already adapt** — only flag if the diff shows the core/framework change **without** the matching downstream edit. `rg -n "<changedSymbol>" packages/visualizer-vscode-ext/src packages/visualizer-web-adapter/src` to find stale call sites. If the same PR already updates the usage, it's not a finding.

For in-repo findings, anchor the inline comment at the **downstream site that is now stale/broken** (the file:line the compiler flagged, or the stale call site). If the required call is entirely absent, anchor at the core/framework change and state what the extension must add. Note that the fix belongs in the **same PR**.

### Step 7 — Evaluate the AFV / VS Code seam (no npm baseline)

- **Sure breaking change** if a consumed command's **identity** changes — `sf.metadata.viz.getVisualizerInfo` / `sf.metadata.viz.showVisualizer` renamed or de-registered; `showVisualizer` removed from `contributes.commands`; the single-string-arg calling convention changes; or `getVisualizerInfo` stops returning truthy for a visualizable file / falsy for a non-visualizable one.
- **Not a break** (do not report): renaming/reshaping _fields_ on the object `getVisualizerInfo` returns — AFV reads no fields, only truthiness.

### Step 8 — Verify before reporting

For every candidate, confirm it against the real baseline vs. local surface — read the actual `.d.ts`/source, not just the diff hunk. If you can't confirm a break is real, downgrade or drop it.

### Step 9 — Report

Group by risk, most severe first. Every finding cites the package, symbol, seam, and concrete consumer consequence. Omit empty sections. Zero sure + zero suspected → emit only the clean summary.

```markdown
## 🔍 Breaking-Change Analysis

**Baseline:** <pkg>@<version> (npm @latest) · **Head:** <branch>@<short-sha>
**Packages analyzed:** <list> · **Skipped (no npm baseline):** <list or "none">
**In-repo consumer typecheck (core/framework → ext/web-adapter):** <✅ passes | 🔴 fails — see findings | n/a>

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

### Step 10 — Post findings as inline PR comments (PR mode only)

PR mode only — requires a `PR_NUMBER` from Step 1. In local mode, stop after printing the Step 9 report in chat; do not run this step.

The summary goes in the **PR description's breaking-change region**; individual findings go as **inline (line-anchored) review comments**. No top-level summary comment.

1. **Update the description's breaking-change region.** **First, if you dispatched the `pr-description` subagent in Step 1, wait for it to finish** — it also edits this PR body, and a concurrent `gh pr edit` would clobber one of the two writes. Once it's done: read the current body (`gh pr view "$PR_NUMBER" --json body --jq .body`), replace the content between `<!-- breaking-change:start -->` … `<!-- breaking-change:end -->` with the Step 9 report (verdict + grouped list + `🤖 Claude Code generated`), and apply with `gh pr edit "$PR_NUMBER" --body-file "$BODY_FILE"`. Preserve everything outside those markers — the `pr-agent:desc` region is owned by the pr-description skill; never touch it. If the markers are absent, append an empty pair at the end first.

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
