---
name: update-documentation
description: Detect and fix documentation drift for the current branch — compare the branch's code changes against the docs of record (per-package READMEs, root README.md, CLAUDE.md) and update the prose so it matches what the code now does. Flags stale descriptions, undocumented new public exports/behavior, and resolved limitations. Edits the docs in the working tree and leaves them UNSTAGED for the developer to review and commit. Invoke it directly (e.g. /update-documentation) whenever you want to check or refresh the docs after making changes. Inspired by afv-audit Mode A. Never touches source code, never commits.
---

# update-documentation

Keep this repo's **docs of record** honest with the code on the current branch. When a change alters a documented fact — an exported symbol, a public API signature, a message-passing contract, an architectural rule — the prose that describes it goes stale. This skill finds that drift and rewrites the affected prose to match, grounded in the actual diff.

**Docs of record** (the only files this skill may edit):

- `packages/core-sdk/README.md`, `packages/framework/README.md`, `packages/visualizer-web-adapter/README.md`, `packages/visualizer-vscode-ext/README.md` — per-package consumer docs.
- root `README.md` — cross-package overview.
- `CLAUDE.md` — architecture / conventions of record.
- `packages/e2e/README.md`, `packages/e2e/web-adapter/README.md`, `packages/e2e/vscode/README.md` — e2e layout, test data, labels, numbered list of tests.

**It never edits source code, tests, or config. It never commits or stages.** All edits land in the working tree **unstaged**; the developer reviews and commits them. Run it on demand — after finishing a change, before opening a PR, or any time you want to confirm the docs still match the code.

**Scope discipline (from afv-audit).** Docs are high-level, long-lived. Do **not** mirror implementation detail into them — no type dumps, directory listings, private helpers, or config values. The question is always: does a documented _promise, behavior, or architectural rationale_ now contradict the code? Only that drift gets fixed. If the code changed but no documented fact is now wrong, do nothing.

## What is drift

Three classes, mirroring afv-audit Mode A:

| Class        | Definition                                                                                                                                 | Fix                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| **Stale**    | A doc describes behavior/shape/rule the code no longer matches (renamed export, changed signature, changed message flow, changed default). | Rewrite the prose to the current reality.                    |
| **Missing**  | The branch adds a new public/consumer-facing export, API, message type, or architectural rule that no doc mentions.                        | Add a concise entry in the right doc, at the right altitude. |
| **Resolved** | A doc states a limitation / gotcha / "not currently used" that this branch has since fixed or changed.                                     | Remove or update the now-false caveat.                       |

Not drift (leave alone): internal refactors with unchanged public shape; new private helpers; test-only changes; anything the docs never promised in the first place.

## Workflow

### Step 1 — Gather the change set

```bash
BASE=main
MB="$(git merge-base HEAD "$BASE")"
git --no-pager diff "$MB"..HEAD --stat          # committed on this branch
git --no-pager diff --stat                       # unstaged
git --no-pager diff --cached --stat              # staged
git --no-pager diff "$MB"..HEAD                  # full committed diff
git --no-pager diff --cached                     # full staged diff
git --no-pager diff                              # full unstaged diff
```

The change set is the **union** of all three full diffs (committed + staged + unstaged). Analyze every one — never rely on `--stat` alone for drift detection.

If nothing in that union under `packages/*/src`, `packages/*/README.md`, `packages/e2e/**`, root `README.md`, root `package.json` scripts, `.github/**`, or `CLAUDE.md` changed, there is no documented surface to drift — report "docs in sync" and stop.

### Step 2 — Map each changed source file to its doc(s) of record

- `packages/core-sdk/src/**` → `packages/core-sdk/README.md` (+ root `README.md` / `CLAUDE.md` if it changes a cross-package contract or architectural rule).
- `packages/framework/src/**` → `packages/framework/README.md` (+ root / `CLAUDE.md` for engine/lifecycle rules).
- `packages/visualizer-web-adapter/src/**` → `packages/visualizer-web-adapter/README.md` (+ root Web SDK section).
- `packages/visualizer-vscode-ext/src/**` → `packages/visualizer-vscode-ext/README.md` (+ `CLAUDE.md` for command/mode/webview architecture).
- Changes to the postMessage contract, `WebviewMessageType`, error handling, feature-flag tiers, or visualization modes → almost always also touch `CLAUDE.md` (it documents all of these).

On a large diff, dispatch an `Explore` subagent to read the candidate docs and return the exact passages that mention the changed symbols/behavior — keep the full doc text out of the main context; edit from the returned passages + line anchors.

### Step 3 — Detect drift, doc by doc

For each candidate doc, walk its content against the full change set (all three diffs) and classify every mismatch as **stale / missing / resolved** (table above). Ground each finding in a specific diff hunk and a specific doc passage. Read the changed source in full when the diff alone is ambiguous — never guess at behavior.

Concrete tripwires in this repo:

- An exported symbol named in a README/CLAUDE.md was **renamed/removed/re-signed** → stale.
- A `WebviewMessageType` value, `PluginDataResponse` field, or `WebVisualizationEngine` method changed → stale in the Webview Architecture / Web SDK sections.
- A **new** public export / message type / setting / command with no mention → missing.
- CLAUDE.md says a mode/feature is "exists but not currently used" / "currently disabled" and the branch enabled it → resolved.

### Step 4 — Apply the edits (unstaged)

For every confirmed drift, edit the doc **in place** with the Edit tool:

- Fix **only** the drifted passage. Preserve document structure, heading order, and voice. Match the surrounding altitude — prose in CLAUDE.md, consumer-facing API notes in READMEs.
- Keep it high-level. Do not paste type signatures or file listings. Describe the promise/behavior, not the implementation.
- Never invent. If you cannot ground an edit in the diff, don't make it — surface it as an open question instead.
- Do not stage or commit. Leave every edit unstaged.

### Step 5 — Report

Print a table of what you changed and why:

```
update-documentation report  (base: main · head: <branch>)

Doc                                   Class     Change
──────────────────────────────────────────────────────────────────────────
packages/core-sdk/README.md           stale     PluginDataResponse gained `fileId` — updated envelope description
CLAUDE.md                             resolved  EasyVisualizerMode now active — removed "not currently used"
packages/visualizer-web-adapter/…     missing   documented new getUpdatedParsedMetadata method
```

Then tell the developer the docs were edited **unstaged** and to review + commit them (`git diff -- <docs>`). If there was **no** drift, say "docs in sync" and edit nothing.

ARGUMENTS: $ARGUMENTS
