---
name: vsix
description: >-
  Build a side-loadable Metadata Visualizer VSIX from one or more OPEN PRs
  (salesforce-metadata-visualizer, optionally plus open salesforce-metadata-plugins
  PRs) combined on a fresh origin/main in a throwaway worktree, never pushed.
  Merges only mechanically resolvable conflicts, builds the dependency graph,
  runs the dev-task gate, then packages the VSIX with any source-built plugin
  UI. Use when the
  user says "build a VSIX from PRs", "combine these PRs into a build", "side-load
  PRs #X #Y", "vsix for PR #N", "test PR #N in VS Code as a VSIX", "package the
  visualizer with plugins PR #M". NOT for publishing to the Marketplace/OpenVSX
  (use `.github/workflows/releasePackage.yml`) or for a live extension-development
  host.
---

# vsix

> ✅ **Local-only build skill — it never publishes and never pushes.** The output is a
> `.vsix` file on disk for `code --install-extension`, and nothing else. It does not
> publish to the VS Code Marketplace or OpenVSX, does not run `npm publish`, and does
> not push a branch or open a PR. Packaging uses `vsce package` (not `vsce publish`);
> the `vscode:prepublish` hook it triggers is only a local production build despite its
> name. To publish, use `.github/workflows/releasePackage.yml` via the `release` skill.
> The one caveat is that installing, building and testing a PR executes PR-controlled
> code on your machine — use only trusted PRs (see "Run autonomously" below).

Combine N open PRs on a fresh `origin/main`, gate them, and produce one VSIX you
can `code --install-extension`. Adapted from `afv-vsix` (einstein-gpt repo) to this
npm-workspaces repo, with the **plugin-dist handling embedded**.

## Run autonomously

Everything happens in disposable worktrees and branches that are never pushed. Work
autonomously through validation, integration, install, build, gate, package, and
reporting. Stop and report for a PR that cannot be fetched or is not open, any
semantic or uncertain merge conflict, or a red gate that is a real cross-PR
regression. Running an install, build, or test still executes PR-controlled code on
the host; use only trusted PRs.

## Why plugin dist needs handling (the trap)

The extension does not read plugin UIs from `node_modules` at runtime. During
webpack compile, `packages/visualizer-vscode-ext/webpack.config.mjs` resolves
`@salesforce/metadata-plugins` and **copies its `dist/plugins/*` into the extension's
own `dist/plugins/`**; `vsce package` triggers `vscode:prepublish`
(`generate:settings && webpack --mode production`) which re-runs that copy and also
**regenerates the plugin settings in `package.json` from the linked plugins**.

So:
- With **no source plugin input**, the VSIX embeds the published
  `@salesforce/metadata-plugins` that `npm ci` installed. Core SDK and framework
  builds are still required before the gate and package.
- With **plugin PRs** (or a visualizer PR that needs unreleased plugin/core-sdk
  behavior), the plugin must be built from source and symlinked in *before* packaging,
  otherwise the VSIX silently ships the OLD plugin UI. Order is load-bearing:
  `core-sdk → plugins → (framework) → extension compile/package`.

## Inputs

| Input | Required | Meaning |
|---|---|---|
| `PRS` | yes (or `PLUGIN_PRS`) | Open PR numbers in `forcedotcom/salesforce-metadata-visualizer` |
| `PLUGIN_PRS` | no | Open PR numbers in `forcedotcom/salesforce-metadata-plugins` to build into the plugin dist |
| `PLUGINS_PATH` | no | Existing plugins checkout or worktree to copy into a disposable plugin worktree |

If the user gives bare numbers, assume visualizer PRs; ask only if a number 404s in
the visualizer repo and exists in plugins.

## Bound variables

```
REPO        = absolute path of the visualizer checkout you were invoked from
TIMESTAMP   = $(date +%Y%m%d-%H%M%S)
SLUG        = vsix-prs-{TIMESTAMP}
WORKTREE    = {REPO}/../worktrees/{SLUG}            # outside the repo → no untracked noise
PLUG_REPO   = plugins source checkout (default {REPO}/../salesforce-metadata-plugins)
PLUG_TREE   = {REPO}/../worktrees/{SLUG}-plugins    # created only for source-plugin builds
```

Use `git -C`, `npm --prefix`, and absolute paths for every command. Never operate on
the invoked visualizer checkout's working tree; `PLUGINS_PATH` is copied into
`{PLUG_TREE}` before any installation, link, or build changes.

## Phases

### Phase 1 — Validate and create the worktree

```bash
gh pr view <N> --repo forcedotcom/salesforce-metadata-visualizer --json number,title,state,headRefName,isDraft,mergeable,changedFiles
gh pr view <M> --repo forcedotcom/salesforce-metadata-plugins --json number,title,state,headRefName,isDraft,mergeable,changedFiles
git -C {REPO} fetch origin main
git -C {REPO} worktree add -b {SLUG} {WORKTREE} origin/main
```

Run the first command for every visualizer PR and the second for every plugin PR.
Reject and report every PR that is not `OPEN`. Record
`git -C {WORKTREE} rev-parse origin/main` as the base SHA.

### Phase 2 — Combine the visualizer PRs

1. `git -C {WORKTREE} fetch origin pull/<N>/head:{SLUG}-pr-<N>` for each PR.
2. **Choose merge order** from file overlap (`git -C {WORKTREE} diff --name-only origin/main...{SLUG}-pr-<N>`):
   disjoint PRs first; overlapping PRs adjacent; smallest diff first inside a cluster;
   PR-number ascending as tie-break. Print the order with a one-line rationale.
3. `git -C {WORKTREE} merge --no-edit {SLUG}-pr-<N>` in that order.
4. **On conflict** — resolve only mechanical conflicts; otherwise stop and report:
   - read base/ours/theirs: `git -C {WORKTREE} show :1:<file>` / `:2:` / `:3:`;
   - automatic union is limited to non-overlapping additions in simple lists or files;
     do not automatically union switches, imports/exports with competing bindings,
     dependency versions, or generated settings;
   - treat a `package-lock.json` conflict as semantic: do not automatically choose a
     side or regenerate it mid-merge; stop and report it;
   - regenerate generated plugin settings during packaging rather than resolving them
     by hand;
   - `git -C {WORKTREE} diff --check`, then marker scan `rg -n '^(<{7}|={7}|>{7})' <files>` must be clean;
   - record each resolved file, chosen content, and rationale in the final manifest,
     then `git -C {WORKTREE} add <files>` and `git -C {WORKTREE} commit --no-edit`.
5. `git -C {WORKTREE} log --oneline origin/main..HEAD` for the manifest.

### Phase 3 — Install (visualizer)

A fresh worktree has no `node_modules`:

```bash
npm --prefix {WORKTREE} ci
```

After all dependency-manifest merges complete, run
`npm --prefix {WORKTREE} install --package-lock-only` when dependency manifests
changed, then run `ci`. If `ci` still reports a manifest/lockfile mismatch, stop and
report it; do not use lockfile recovery for registry authentication or network
failures. Record every lockfile reconciliation, including its reason and resulting
working-tree changes, in the final manifest. Configure registry authentication for
the environment before installing.

### Phase 4 — Build dependencies and optional source plugin

1. **Build core-sdk** in every mode (its exports resolve from `dist/`):
   `npm --prefix {WORKTREE} run build:core-sdk`.
2. **Source-plugin mode** applies only when `PLUGIN_PRS` or `PLUGINS_PATH` is given,
   or when the merged visualizer PRs require unreleased plugin/core-sdk behavior.
   - If `PLUGINS_PATH` is given, create `{PLUG_TREE}` from it with
     `git clone --shared "$PLUGINS_PATH" "$PLUG_TREE"`. Use its checked-out HEAD as
     the base, then merge any requested plugin PRs.
   - Otherwise, clone the plugins repo with
     `gh repo clone forcedotcom/salesforce-metadata-plugins "$PLUG_REPO"` when
     `{PLUG_REPO}` is absent, then create its worktree with
     `git -C "$PLUG_REPO" fetch origin main && git -C "$PLUG_REPO" worktree add -b "{SLUG}-plugins" "{PLUG_TREE}" origin/main`.
   - Fetch each plugin PR from the canonical repository, even when `{PLUG_TREE}` was
     cloned from `PLUGINS_PATH`:
     `git -C "{PLUG_TREE}" fetch https://github.com/forcedotcom/salesforce-metadata-plugins.git pull/<M>/head:{SLUG}-plugin-pr-<M`.
     Merge using Phase 2's conflict rules, then apply Phase 3's lockfile and reporting
     rules before `npm --prefix "{PLUG_TREE}" ci`.
3. **Point a source plugin at the worktree core-sdk**:
   ```bash
   SITE="{PLUG_TREE}/node_modules/@salesforce/metadata-core-sdk"
   [ -e "$SITE" ] && [ ! -L "$SITE" ] && [ ! -e "$SITE.npm-backup" ] && mv "$SITE" "$SITE.npm-backup"
   ln -sfn "{WORKTREE}/packages/core-sdk" "$SITE"
   ```
4. **Build the source plugin dist**: `npm --prefix {PLUG_TREE} run build`. Confirm its
   required UI bundles exist and are newer than the merge.
5. **Link a source plugin into the visualizer** after `npm ci`:
   ```bash
   SITE="{WORKTREE}/node_modules/@salesforce/metadata-plugins"
   [ -e "$SITE" ] && [ ! -L "$SITE" ] && [ ! -e "$SITE.npm-backup" ] && mv "$SITE" "$SITE.npm-backup"
   ln -sfn "{PLUG_TREE}" "$SITE"
   readlink "$SITE"
   ```
6. **Build framework** in every mode after the selected plugin is ready:
   `npm --prefix {WORKTREE} run build:framework`.

### Phase 5 — Dev-task gate (post-merge audit)

Run from the worktree **root**, in order, stop at first red:

```bash
npm --prefix {WORKTREE} run lint
npm --prefix {WORKTREE} run typecheck
npm --prefix {WORKTREE} test
```

(`verify` = lint && typecheck && build && test; dependencies are already built in
Phase 4, so run the three checks above rather than building twice.) This intentionally
validates the dependency graph that will be packaged. If a source plugin is linked,
also run its typecheck and tests separately.

- Red in a file a Phase-2 conflict touched → re-resolve and re-run.
- Red elsewhere → real cross-PR regression: **report and stop**.
- With a source plugin, run `npm --prefix {PLUG_TREE} run typecheck` and
  `npm --prefix {PLUG_TREE} test`.

### Phase 6 — Build the VSIX

```bash
npm --prefix {WORKTREE} run package:visualizer
```

`package:visualizer` runs `vsce package --no-dependencies`, whose `vscode:prepublish`
regenerates plugin settings and rebuilds in production mode. Derive the newly created
artifact path from the merged extension manifest:

```bash
EXTENSION={WORKTREE}/packages/visualizer-vscode-ext
VSIX=$(node -p "const path=require('node:path'); const p=require(process.argv[1]); path.join(process.argv[2], p.name + '-' + p.version + '.vsix')" "$EXTENSION/package.json" "$EXTENSION")
test -f "$VSIX"
```

Validate the artifact:

```bash
unzip -l "$VSIX" | rg 'extension/dist/extension|extension/dist/plugins/.*/ui|extension/package.json'
```

Require the extension bundle, the generated extension `package.json`, and the expected
UI bundles for selected UI plugins. When source plugin PRs were included, require a
file that proves the changed plugin code is in the archive, such as a new plugin id
folder or `unzip -p "$VSIX" <ui bundle> | rg -c '<a string from the PR>'`. Also check
`git -C {WORKTREE} status --short` — `generate:settings` may have modified
`packages/visualizer-vscode-ext/package.json`; that is expected and stays in the throwaway tree.

### Phase 7 — Report (then stop)

1. **Absolute VSIX path** + `code --install-extension <abs path>`.
2. **Manifest**: visualizer PRs (number, title, merge order + rationale), plugin PRs or `PLUGINS_PATH` (and its HEAD SHA), and every conflict resolved (file + chosen content + rationale).
3. **Plugin-dist note**: which plugin source was embedded (published `X.Y.Z` vs built from `{PLUG_TREE}`), and the `dist/plugins/*` ids found in the VSIX.
4. **Gate result** (lint / typecheck / test, plus source-plugin typecheck/test if run) and every lockfile reconciliation.
5. **Base SHA** of `origin/main` for reproducibility.
6. **Teardown** (mention, don't auto-run — the user may want to rebuild):
   ```bash
   git -C {REPO} worktree remove --force {WORKTREE}
   git -C {REPO} branch -D {SLUG}
    git -C {PLUG_REPO} worktree remove --force {PLUG_TREE}   # only if created as a worktree
    git -C {PLUG_REPO} branch -D {SLUG}-plugins              # only if created as a worktree
    ```
   For a clone-based `{PLUG_TREE}`, report its absolute path for manual removal instead
   of running worktree cleanup commands.

## Pitfalls

| Pitfall | Fix |
|---|---|
| Branching off local `main` | `git fetch origin main`, branch off `origin/main`. |
| Linking the plugin, then running `npm ci/install` | Install clobbers symlinks. Link last; re-link if you reinstall. |
| Packaging without rebuilding after linking | Stale plugin UI in the VSIX. `package:visualizer` runs the production build; verify the archive. |
| Plugin built before core-sdk | Plugin typechecks/bundles against stale or published core-sdk. Build core-sdk first, symlink it into the plugin. |
| Framework built before plugin | Framework imports plugin types; build plugin first. |
| Removing a package under `node_modules` | Move it aside to `.npm-backup` before creating the link. |
| Missing plugins checkout | Clone with `gh repo clone forcedotcom/salesforce-metadata-plugins {PLUG_REPO}`. |
| Using `npm run verify` as the gate | Builds again and double-spends minutes; run lint/typecheck/test. |
| Relative VSIX path in the report | Always absolute. |
| Pushing the integration branch or opening a PR | This skill never pushes. |
| Skipping a conflicting PR | Every PR stays in; mechanically resolve or report. |
| Running anything against `{REPO}` working tree | All commands target `{WORKTREE}` / `{PLUG_TREE}`. |
