---
name: pr-review
description: Review the current branch's changes (or a specified PR) for correctness, architecture conformance, and repo conventions. Produces grounded, actionable findings ranked by severity. Enforces this repo's dependency direction, ESM rules, platform-agnostic constraints, and test expectations, including e2e coverage.
---

# PR Review

Review the changes on the current branch (or a specified PR) and produce a focused, severity-ranked set of findings a maintainer can act on. Every finding must point to a specific file and line and explain the concrete consequence — no vague style nits, no invented problems.

## Arguments

- `$ARGUMENTS` — Optional. Either a base branch to diff against (e.g., `main`, the default) or a PR number/URL. If a PR number is given and `gh` is available, fetch that PR's diff instead of the local branch.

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
  gh pr diff <number>
  gh pr view <number>
  ```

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

### Step 5 (optional): Post the Review

Only if the user explicitly asks to post the review to the PR:

- With `gh`: `gh pr review <number> --comment --body "<review>"` (use `--comment`, not `--approve`/`--request-changes`, unless the user specifies).
- Confirm the PR number and that the user wants it posted publicly **before** running. Default to printing the review locally.
