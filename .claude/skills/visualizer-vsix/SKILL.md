---
name: visualizer-vsix
description: >-
  Build a side-loadable Metadata Visualizer VSIX from one or more OPEN PRs
  (salesforce-metadata-visualizer, optionally plus open salesforce-metadata-plugins
  PRs) combined on a fresh origin/main in a throwaway worktree — never pushed.
  Merges the PRs (conflicts resolved autonomously), runs the dev-task gate, then
  performs the plugin-dist step (link + build core-sdk → plugins, recompile the
  extension so the plugin UI is NOT stale) and packages the VSIX. Use when the
  user says "build a VSIX from PRs", "combine these PRs into a build", "side-load
  PRs #X #Y", "vsix for PR #N", "test PR #N in VS Code as a VSIX", "package the
  visualizer with plugins PR #M". NOT for publishing to the Marketplace/OpenVSX
  (use release-packages / the release workflow) and NOT for a live dev host (use
  run-visualizer).
---

# visualizer-vsix

Combine N open PRs on a fresh `origin/main`, gate them, and produce one VSIX you
can `code --install-extension`. Adapted from `afv-vsix` (einstein-gpt repo) to this
npm-workspaces repo, with the **plugin-dist handling embedded**.

## Run autonomously

Everything happens inside a disposable worktree + branch that is never pushed, so
**do not ask for approval** between steps: merge, resolve conflicts, install, gate,
build, report. Stop only for (a) a PR that cannot be fetched or is closed/merged,
(b) a conflict where both sides ship genuinely contradictory intent, (c) a red gate
that is a real cross-PR regression. Those are *reports*, not approval gates.

## Why plugin dist needs handling (the trap)

The extension does not read plugin UIs from `node_modules` at runtime. During
webpack compile, `packages/visualizer-vscode-ext/webpack.config.mjs` resolves
`@salesforce/metadata-plugins` and **copies its `dist/plugins/*` into the extension's
own `dist/plugins/`**; `vsce package` triggers `vscode:prepublish`
(`generate:settings && webpack --mode production`) which re-runs that copy and also
**regenerates the plugin settings in `package.json` from the linked plugins**.

So:
- With **no plugin PRs**, the VSIX embeds the published `@salesforce/metadata-plugins`
  that `npm ci` installed (root devDependency) — nothing to do.
- With **plugin PRs** (or a visualizer PR that needs unreleased plugin/core-sdk
  behavior), the plugin must be built from source and symlinked in *before* packaging,
  otherwise the VSIX silently ships the OLD plugin UI. Order is load-bearing:
  `core-sdk → plugins → (framework) → extension compile/package`.

## Inputs

| Input | Required | Meaning |
|---|---|---|
| `PRS` | yes (or `PLUGIN_PRS`) | Open PR numbers in `forcedotcom/salesforce-metadata-visualizer` |
| `PLUGIN_PRS` | no | Open PR numbers in `forcedotcom/salesforce-metadata-plugins` to build into the plugin dist |
| `PLUGINS_PATH` | no | Instead of PRs: an existing plugins worktree to use as-is (like `run-visualizer`) |

If the user gives bare numbers, assume visualizer PRs; ask only if a number 404s in
the visualizer repo and exists in plugins.

## Bound variables

```
REPO        = absolute path of the visualizer checkout you were invoked from
TIMESTAMP   = $(date +%Y%m%d-%H%M%S)
SLUG        = vsix-prs-{TIMESTAMP}
WORKTREE    = {REPO}/../worktrees/{SLUG}            # outside the repo → no untracked noise
PLUG_REPO   = sibling checkout …/salesforce-metadata-plugins (default {REPO}/../salesforce-metadata-plugins)
PLUG_TREE   = {REPO}/../worktrees/{SLUG}-plugins    # only when PLUGIN_PRS / needed
```

Use `git -C`, `npm --prefix`, and absolute paths for **every** command (this machine
re-prompts on `cd`-compound and env-prefixed commands). Never operate on `{REPO}`'s
working tree itself.

## Phases

### Phase 1 — Validate and create the worktree

```bash
gh pr view <N> --repo forcedotcom/salesforce-metadata-visualizer --json number,title,state,headRefName,isDraft,mergeable,changedFiles
git -C {REPO} fetch origin main
git -C {REPO} worktree add -b {SLUG} {WORKTREE} origin/main
```

Reject (and report) any PR that is not `OPEN`. Record `git -C {WORKTREE} rev-parse origin/main` as the base SHA.

### Phase 2 — Combine the visualizer PRs

1. `git -C {WORKTREE} fetch origin pull/<N>/head:pr-<N>` for each PR.
2. **Choose merge order** from file overlap (`git -C {WORKTREE} diff --name-only origin/main...pr-<N>`):
   disjoint PRs first; overlapping PRs adjacent; smallest diff first inside a cluster;
   PR-number ascending as tie-break. Print the order with a one-line rationale.
3. `git -C {WORKTREE} merge --no-edit pr-<N>` in that order.
4. **On conflict** — resolve, never skip a PR:
   - read base/ours/theirs: `git -C {WORKTREE} show :1:<file>` / `:2:` / `:3:`;
   - for the common case (both add to the same list/imports/switch/barrel export) take the **union**
     and verify everything kept is actually referenced;
   - `package-lock.json` conflicts: take `origin/main`'s version, then regenerate with
     `npm --prefix {WORKTREE} install --package-lock-only` after all merges;
   - `CHANGELOG.md` / generated settings in `package.json`: union, regenerated later by Phase 4;
   - `git -C {WORKTREE} diff --check`, then marker scan `rg -n '^(<{7}|={7}|>{7})' <files>` must be clean;
   - `git -C {WORKTREE} add <files>` and `git -C {WORKTREE} commit --no-edit`.
5. `git -C {WORKTREE} log --oneline origin/main..HEAD` for the manifest.

### Phase 3 — Install (visualizer)

A fresh worktree has no `node_modules`:

```bash
npm --prefix {WORKTREE} ci
```

Fallback to `npm --prefix {WORKTREE} install` only if `ci` fails on a lockfile mismatch
caused by a merged PR's dependency change (note it in the report). Nexus auth comes from `~/.npmrc`.

### Phase 4 — Plugin dist (embedded) — skip entirely if no `PLUGIN_PRS` / `PLUGINS_PATH`

1. **Plugins tree.**
   - `PLUGINS_PATH` given → `PLUG_TREE = PLUGINS_PATH`, no merging.
   - else: `git -C {PLUG_REPO} fetch origin main`, `git -C {PLUG_REPO} worktree add -b {SLUG}-plugins {PLUG_TREE} origin/main`,
     fetch each `pull/<M>/head:pr-<M>` and merge with the same ordering + conflict rules as Phase 2.
   - `npm --prefix {PLUG_TREE} ci`.
2. **Build core-sdk first** (plugins consume its built `dist/`, and the extension must bundle the same copy):
   `npm --prefix {WORKTREE} run build:core-sdk`.
3. **Point the plugin at the worktree core-sdk** (move-aside, `rm -rf` on link sites is deny-gated):
   ```bash
   SITE={PLUG_TREE}/node_modules/@salesforce/metadata-core-sdk
   [ -e "$SITE" ] && [ ! -L "$SITE" ] && [ ! -e "$SITE.npm-backup" ] && mv "$SITE" "$SITE.npm-backup"
   ln -sfn {WORKTREE}/packages/core-sdk "$SITE"
   ```
4. **Build the plugin dist** (tsc + React apps): `npm --prefix {PLUG_TREE} run build`.
   Confirm `{PLUG_TREE}/dist/plugins/*/ui/` exists and is newer than the merge.
5. **Link the plugin into the visualizer** — must be done *after* `npm ci` (install clobbers symlinks) and **never run npm install again afterwards**:
   ```bash
   SITE={WORKTREE}/node_modules/@salesforce/metadata-plugins
   [ -e "$SITE" ] && [ ! -L "$SITE" ] && [ ! -e "$SITE.npm-backup" ] && mv "$SITE" "$SITE.npm-backup"
   ln -sfn {PLUG_TREE} "$SITE"
   readlink "$SITE"      # must print {PLUG_TREE}
   ```
6. **Build framework** against the linked plugin types: `npm --prefix {WORKTREE} run build:framework`
   (framework imports the plugin's exported types, so plugin must be built first).

If the merged visualizer PRs changed core-sdk/framework public API that the *published*
plugin doesn't know, Phase 4 is also required even without plugin PRs — build the
plugins `main` (omit merging) so both sides agree.

### Phase 5 — Dev-task gate (post-merge audit)

Run from the worktree **root**, in order, stop at first red:

```bash
npm --prefix {WORKTREE} run lint
npm --prefix {WORKTREE} run typecheck
npm --prefix {WORKTREE} test
```

(`verify` = lint && typecheck && build && test; building is done in Phases 4/6, so run the three above, not `verify`, to avoid building twice.)

- Red in a file a Phase-2 conflict touched → re-resolve and re-run.
- Red elsewhere → real cross-PR regression: **report and stop**.
- With a linked plugin, lint/typecheck of the visualizer root does not cover the plugin; also run `npm --prefix {PLUG_TREE} run typecheck` and `npm --prefix {PLUG_TREE} test`.

### Phase 6 — Build the VSIX

```bash
npm --prefix {WORKTREE}/packages/visualizer-vscode-ext run compile   # re-runs the plugin-dist copy
ls {WORKTREE}/packages/visualizer-vscode-ext/dist/plugins            # expect the plugin ids from the linked dist
npm --prefix {WORKTREE} run package:visualizer
```

`package:visualizer` runs `vsce package --no-dependencies`, whose `vscode:prepublish`
regenerates plugin settings and rebuilds in production mode. Output:
`{WORKTREE}/packages/visualizer-vscode-ext/*.vsix`.

Validate the artifact:

```bash
unzip -l <vsix> | rg 'dist/extension|dist/plugins/.*/ui|package.json'
```

Require: the extension bundle, one `dist/plugins/<id>/ui/` per plugin, and — when
plugin PRs were included — a file that proves the new plugin code is inside (e.g. the
new plugin id folder, or `unzip -p <vsix> <ui bundle> | rg -c '<a string from the PR>'`).
Also check `git -C {WORKTREE} status --short` — `generate:settings` may have modified
`packages/visualizer-vscode-ext/package.json`; that is expected and stays in the throwaway tree.

### Phase 7 — Report (then stop)

1. **Absolute VSIX path** + `code --install-extension <abs path>`.
2. **Manifest**: visualizer PRs (number, title, merge order + rationale), plugin PRs or `PLUGINS_PATH` (and its HEAD SHA), conflicts resolved (file + resolution).
3. **Plugin-dist note**: which plugin source was embedded (published `X.Y.Z` vs built from `{PLUG_TREE}`), and the `dist/plugins/*` ids found in the VSIX.
4. **Gate result** (lint / typecheck / test, plus plugin typecheck/test if run).
5. **Base SHA** of `origin/main` for reproducibility.
6. **Teardown** (mention, don't auto-run — the user may want to rebuild):
   ```bash
   git -C {REPO} worktree remove --force {WORKTREE}
   git -C {REPO} branch -D {SLUG}
   git -C {PLUG_REPO} worktree remove --force {PLUG_TREE}   # if created
   git -C {PLUG_REPO} branch -D {SLUG}-plugins              # if created
   ```

## Pitfalls

| Pitfall | Fix |
|---|---|
| Branching off local `main` | `git fetch origin main`, branch off `origin/main`. |
| Linking the plugin, then running `npm ci/install` | Install clobbers symlinks. Link last; re-link if you reinstall. |
| Packaging without recompiling after linking | Stale plugin UI in the VSIX. Phase 6 `compile` + `package` re-run the copy; verify with `unzip -l`. |
| Plugin built before core-sdk | Plugin typechecks/bundles against stale or published core-sdk. Build core-sdk first, symlink it into the plugin. |
| Framework built before plugin | Framework imports plugin types; build plugin first. |
| `rm -rf node_modules/@salesforce/...` | Deny-gated; move-aside to `.npm-backup` + `ln -sfn`. |
| Plugin repo clone over SSH | forcedotcom repos use HTTPS here; `gh auth` covers them. |
| Using `npm run verify` as the gate | Builds again and double-spends minutes; run lint/typecheck/test. |
| Relative VSIX path in the report | Always absolute. |
| Pushing the integration branch or opening a PR | This skill never pushes. |
| Skipping a conflicting PR | Every PR stays in; resolve or report. |
| Running anything against `{REPO}` working tree | All commands target `{WORKTREE}` / `{PLUG_TREE}`. |
