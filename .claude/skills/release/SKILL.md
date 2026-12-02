---
name: release
description: >-
  Operator entry point for releasing the Metadata Visualizer monorepo packages
  (core-sdk, viz-core, vscode-ext, metadata-visualizer-web). Detects release state
  read-only (unreleased commits per package, plugins pin drift, open release PRs,
  workflow runs, npm/tag state), plans the strict publish order
  (core-sdk -> plugins -> viz-core -> vscode-ext / web), drives the CI-driven flow
  (dispatch prepareRelease.yml, finish the release branch, merge the release PR,
  watch releasePackage.yml), runs dry-runs, handles the hotfix lane, and debugs a
  failed release against a known-failure playbook. Every side effect is
  confirmation-gated; it never merges or publishes on its own. Use when someone
  explicitly asks to release a package, check release status, or debug a failed release.
---

# release

> **WRITE skill with side effects outside the local repo.** It dispatches GitHub
> workflows, pushes release branches, and merging a release PR publishes to npm,
> the VS Code Marketplace and OpenVSX **irreversibly**. Every side-effecting step is
> separately human-gated: approval of one step never carries to the next. It is
> **read-only by default** (status/detection only) until you explicitly say otherwise.

Front door for releasing this monorepo. The release is **CI-driven**: nothing is
published from a laptop. This skill detects where you are, tells you the next
safe step, and — only after you confirm — performs the local/GitHub steps around the
pipeline.

## Safety posture

- **Read-only by default.** Step 2 only reads. Nothing mutates until you confirm.
- **Merging a release PR is the publish button.** Merge triggers `releasePackage.yml`,
  which tags, creates the GitHub Release, publishes to the Marketplace / OpenVSX
  (vscode-ext) and npm. Marketplace and npm versions cannot be re-used or cleanly
  unpublished. Never merge, and never dispatch a non-dry-run `releasePackage.yml`,
  without an explicit, current "yes" from the user for that exact package + version.
- Confirm separately before each of: dispatching a workflow, committing/pushing to a
  release branch, merging a PR. Approval for one does not carry to the next.
- No credentials are needed locally and none should be requested. CI uses
  `IDEE_GH_TOKEN`, `NPM_TOKEN` and the Marketplace/OpenVSX tokens.
- Use `git -C <path>` and `gh --repo forcedotcom/salesforce-metadata-visualizer`;
  avoid `cd && git` chains and env-var prefixes.

## Background (the mental map)

| Release alias (tag + branch) | Directory | npm / marketplace name |
|---|---|---|
| `core-sdk` | `packages/core-sdk` | `@salesforce/metadata-core-sdk` |
| `viz-core` | `packages/framework` | `@salesforce/metadata-visualizer-core` |
| `vscode-ext` | `packages/visualizer-vscode-ext` | `salesforcedx-metadata-visualizer-vscode` |
| `metadata-visualizer-web` | `packages/visualizer-web-adapter` | `@salesforce/metadata-visualizer-web` |

- Tags: `<alias>@<version>` (e.g. `viz-core@1.15.0`). Branches: `release/<alias>@<version>`
  and `hotfix/<alias>@<version>`. Trunk-based: everything merges to `main`.
- **Publish order (strict):** `core-sdk` -> plugins (external repo,
  `@salesforce/metadata-plugins`) -> `viz-core` -> `vscode-ext` / `metadata-visualizer-web`.
  `viz-core` depends on `core-sdk` **and** `@salesforce/metadata-plugins`;
  `vscode-ext` and `metadata-visualizer-web` depend on `core-sdk` and `viz-core`.
- npm publish covers `core-sdk`, `viz-core`, `metadata-visualizer-web`. `vscode-ext` ships
  as a VSIX to the VS Code Marketplace + OpenVSX and is attached to its GitHub Release.
- Pipeline files (read them, they win over this document):
  `.github/workflows/prepareRelease.yml` (manual dispatch: package, bump-type, optional
  custom-version -> opens `release/<alias>@<version>` PR), `releasePackage.yml` (on merged
  `release/*` or `hotfix/*` PR, or manual dispatch with `dry-run`), `tagAndRelease.yml`,
  `publishVSCodeWithoutCTC.yml`, `publishOpenVSXWithoutCTC.yml`, `onPluginsRelease.yml`.
- `releasePackage.yml` phases: detect -> validate (branch version must equal
  `package.json`) -> build + unit tests -> VS Code E2E + Web E2E (both must pass for
  **every** package) -> tag + GitHub Release -> marketplace (vscode-ext) -> npm -> notify.
- `scripts/prepare-release.js` bumps the target `package.json`. For `core-sdk` it rewrites
  the `@salesforce/metadata-core-sdk` range in framework/vscode-ext/web; for `viz-core` it
  rewrites the `@salesforce/metadata-visualizer-core` range in vscode-ext/web. It does
  **not** bump those dependents' own versions, does **not** touch the
  `@salesforce/metadata-plugins` pin, and does **not** update the root `package-lock.json`.
- Known gates/quirks: npm publish only runs when the repo variable
  `NPM_PUBLISHING_ENABLED == 'true'`; `notify-downstream` is `if: false` (disabled);
  the plugins repo's `plugins-released` dispatch is also disabled, so the
  `onPluginsRelease.yml` receiver is live but never fires today.

## Step 1: Load context

1. Refresh: `git -C <repo> fetch origin main --tags`. Work from `origin/main`, not a
   stale local checkout.
2. Re-read `CLAUDE.md` "Release Pipeline" and the workflows named above; if they differ
   from this document, **the live files win** and the difference is a doc gap to report.
3. Identify intent: status only, release package X, dry-run, hotfix, debug a failure, or
   a process question. Default to status.

## Step 2: Detect state (read-only)

Run what applies; report a compact table (package, last tag, unreleased commits, verdict).

```bash
# Last released version per package (tags) and what is unreleased since
git -C <repo> tag -l 'core-sdk@*' --sort=-v:refname        # take the first line; repeat per alias
git -C <repo> log --oneline <last-tag>..origin/main -- packages/<dir>
# Published npm versions (what consumers actually get)
npm view @salesforce/metadata-core-sdk version
npm view @salesforce/metadata-visualizer-core version
npm view @salesforce/metadata-visualizer-web version
# Plugins drift: latest plugins release vs the pin framework ships with
npm view @salesforce/metadata-plugins version
jq -r '.dependencies["@salesforce/metadata-plugins"]' packages/framework/package.json
# In-flight release work and pipeline health
gh pr list --repo forcedotcom/salesforce-metadata-visualizer --state open --search "head:release/"
gh pr list --repo forcedotcom/salesforce-metadata-visualizer --state open --search "head:hotfix/"
gh run list --repo forcedotcom/salesforce-metadata-visualizer --workflow releasePackage.yml -L 5
gh variable list --repo forcedotcom/salesforce-metadata-visualizer   # NPM_PUBLISHING_ENABLED (may need admin)
```

Interpret:

- **Unreleased commits touching a package's directory** -> candidate for release. A commit
  that only touches tests/docs/CI is usually not worth a release; say so.
- **Tag exists but npm lacks the version** (or the reverse) -> a half-published release;
  go to the failure playbook before starting anything new.
- **Latest plugins version > framework's `@salesforce/metadata-plugins` range** -> `viz-core`
  would ship stale plugins; flag it (a dependency-sync skill, if available, can produce the full drift report).
- **Open `release/*` PR already exists** for the package -> continue it, do not start another.
- `package.json` version vs last tag mismatch on `main` -> investigate before proceeding.

## Step 3: Plan and route (confirmation-gated)

### 3a. Decide what to release and the bump

1. For each candidate package, run `breaking-change-analysis` (it diffs the exported surface
   against the last npm release). A "sure breaking change" means `major`; new exports/behavior
   mean `minor`; fixes only mean `patch`. Show the reasoning and let the user override.
2. Build the ordered plan from the dependency order. Typical cascades:
   - core-sdk change that framework/hosts consume -> `core-sdk`, then `viz-core`, then
     `vscode-ext` and/or `metadata-visualizer-web` as needed.
   - plugins released and wanted in the product -> bump the plugins pin in `viz-core`
     (see 3c), then `viz-core`, then `vscode-ext` / `metadata-visualizer-web`.
   - Only host-side change -> just that host package.
   A dependent needs its own release when it must publish the new dependency range or
   code; the script does not do that for you.
3. Present the plan (package, current -> new version, branch name, order). **Releases are
   sequential: one package per release PR, and the next package's PR is only opened after
   the previous one has finished publishing**, because the next package's range must
   resolve on npm.

### 3b. Dispatch `prepareRelease.yml` (confirm first)

**STOP and ask for an explicit yes** (package, bump, resulting version) before running the dispatch.

```bash
gh workflow run prepareRelease.yml --repo forcedotcom/salesforce-metadata-visualizer \
  -f package=<core-sdk|viz-core|vscode-ext|metadata-visualizer-web> \
  -f bump-type=<patch|minor|major> [-f custom-version=<x.y.z>]
```

It opens `release/<alias>@<version>` and a PR titled `chore(<alias>): release v<version>`
with the version bump, dependent range updates and an auto-generated CHANGELOG section.
Poll `gh pr list --search "head:release/<alias>@"` until the PR appears.

### 3c. Finish the release branch (confirm before pushing)

**STOP and ask for an explicit yes** before committing or pushing to the release branch (local edits to the throwaway worktree are fine; the push is gated).

The generated PR is not release-ready. Recent releases each carried a follow-up commit.
Check out the release branch in a throwaway worktree and:

1. **Curate the changelog** with the `update-changelog` skill (pass the package; note it
   names the framework directory `framework`, tag alias `viz-core`).
2. **Sync the lockfile**: `package-lock.json` records workspace versions and the script
   does not update it (`npm install --package-lock-only`). Commit it.
3. **Plugins pin (viz-core only):** if releasing `viz-core` to pick up a newer plugins
   release, set `@salesforce/metadata-plugins` in `packages/framework/package.json` to the
   new range and refresh the lockfile. Prior releases did exactly this
   (`chore(deps): update metadata-plugins to ^x.y.z and curate x.y.z changelog`).
4. Run `npm run verify` (lint + typecheck + build + test). The pipeline re-runs build,
   unit tests and both E2E suites; failing early is cheaper.
5. After the explicit yes, push the follow-up commit to the release branch with plain
   `git -C <worktree> push` (use the `raise-pr` skill only for opening PRs). Let CI go green on the PR.

### 3d. Dry-run (recommended for major bumps or first use)

**STOP and ask for an explicit yes** before dispatching, even though `dry-run=true` skips publishing: it still consumes CI and must target the right ref. Confirm `dry-run=true` is in the command.

`releasePackage.yml` accepts `dry-run`: it runs detect, validate, build, unit tests and both
E2E suites but skips tag, GitHub Release, marketplace and npm (npm is chained behind the tag
job, so it is skipped too).

```bash
gh workflow run releasePackage.yml --repo forcedotcom/salesforce-metadata-visualizer \
  --ref release/<alias>@<version> -f package=<alias> -f dry-run=true
```

Watch with `gh run watch`. Note: on `workflow_dispatch` the version is read from `package.json`
on that ref, so dispatch against the release branch, not `main`.

### 3e. Merge = publish (explicit confirmation required)

**STOP and ask for an explicit yes** for this exact package + version. A yes to 3b, 3c or 3d does not count.

State exactly what will happen ("merging release/core-sdk@1.11.0 will tag core-sdk@1.11.0,
create the GitHub Release, and publish to npm if NPM_PUBLISHING_ENABLED is true"), ask,
and only on an explicit yes merge with `gh pr merge <n> --repo ... --merge` (the repo's
history shows merge commits for release PRs: `Merge pull request #166 from
forcedotcom/release/viz-core@1.15.0`). Then watch the resulting `releasePackage.yml` run.

### 3f. Post-publish verification

```bash
git -C <repo> ls-remote --tags origin '<alias>@<version>'
gh release view '<alias>@<version>' --repo forcedotcom/salesforce-metadata-visualizer
npm view <npm-name> version        # must equal the released version (non-vscode packages)
```

For `vscode-ext` also check the Marketplace and OpenVSX listing and that the release has the
VSIX asset. Then move to the next package in the plan, and finish with the downstream list
(Step 5).

### Hotfix lane

**STOP and ask for an explicit yes** before each side-effecting step here (creating/pushing the `hotfix/*` branch, opening the PR, dry-run dispatch, and especially merge, which publishes). Approval of one step does not carry to the next.

Branch `hotfix/<alias>@<version>` **from the release tag** (`git worktree add -b ... <tag>`),
apply the fix, bump the version (patch), curate the changelog, PR into `main`. Merging a
`hotfix/*` PR triggers the same `releasePackage.yml`. Run the same gates; do not skip E2E.
Cherry-pick-forward is not needed because the hotfix PR merges to trunk.

## Step 4: Failure playbook

Always start with `gh run view <id> --repo ... --log-failed`.

| Symptom | Cause | Action |
|---|---|---|
| `Version mismatch: package.json has X but branch indicates Y` | Release branch name and `package.json` disagree | Fix the version (or rename) on the release branch; do not re-dispatch from `main` |
| `Tag <alias>@<v> already exists` | A prior run tagged before failing, or a re-run | The tag job is not idempotent (`tagAndRelease.yml` fails if the tag exists), and `npm-publish` and the marketplace jobs need `tag-and-release` to succeed, so re-running the workflow cannot publish. Inspect what already published (`npm view`, `gh release view`, Marketplace). If something published, cut the next patch. If **nothing** published (tag/release only), a repo admin may delete that tag and GitHub Release (separate explicit confirmation) and re-run; otherwise cut the next patch. Never delete a tag whose version reached npm/Marketplace |
| Build / unit / E2E job red | Real regression, flaky E2E, or Marketplace-cache issue | Fix forward on the release branch for real failures; re-run failed jobs only for flakes. Both E2E suites gate every package, including core-sdk |
| npm job skipped, everything else green | `NPM_PUBLISHING_ENABLED` is not `true` | Report it; the owner of repo variables must enable it. **A plain re-run will not publish**: the tag already exists, so `tag-and-release` fails and `npm-publish` is skipped. Follow the `Tag already exists` recovery above (delete tag + release if nothing published, then re-run; or cut the next patch) |
| `Version x is already published to npm - skipping` | Re-run after partial success | Expected and safe |
| npm `403` / auth error | `NPM_TOKEN` missing or lacks write | Escalate to repo admins; no local workaround |
| Vulnerability check failed | Known-compromised dependency found in the tree | Do not bypass; update the dependency |
| VSIX publish failed (Marketplace/OpenVSX) | Token/availability | Retry the corresponding `publishVSCode*`/`publishOpenVSX*` workflow manually with the artifact; never rebuild a different VSIX for the same version |
| Release PR merged but no run started | PR head branch not `release/*`/`hotfix/*`, or dispatch needed | Dispatch `releasePackage.yml` manually with the package (version read from `package.json`) |
| Downstream consumers did not update | `notify-downstream` is disabled | Expected; find and bump consumer pins by hand (a dependency-sync skill, if available, can help) |

## Step 5: After the cut

- List consumers that pin these packages and need a follow-up bump: `sfdx-metadata-visualization-service`
  (core-sdk + metadata-visualizer-web), Codey Studio, and the AFV extension. This skill only
  reminds; it does not bump consumers.
- If the process fought you, report the gap (stale doc, missing guard) to the user instead
  of silently working around it.

## Answering questions

Ground answers in the live workflows and `CLAUDE.md` "Release Pipeline", quote the relevant
file, and flag when this skill or the docs are behind the workflows.
