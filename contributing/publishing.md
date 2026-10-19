# Publishing Guide

## Contents

- [Overview](#overview)
- [Version Numbering](#version-numbering)
- [Workflow Overview](#workflow-overview)
- [Workflow Architecture](#workflow-architecture)
- [Releasing a Package](#releasing-a-package)
- [Coordinated Multi-Package Release](#coordinated-multi-package-release)
- [Post-Release](#post-release)
- [Special Cases](#special-cases)
- [Troubleshooting](#troubleshooting)

---

## Overview

The Salesforce Metadata Visualizer is a monorepo containing three packages:

| Package      | Description                                                          |
| ------------ | -------------------------------------------------------------------- |
| `core-sdk`   | Core SDK with shared types, parsing utilities, and plugin interfaces |
| `viz-core`   | Framework layer connecting plugins to the rendering engine           |
| `vscode-ext` | VS Code extension packaging and UI integration                       |

### Release Model

- **Trunk-based development**: `main` is the only long-lived branch. All feature work merges to `main` via squash merge.
- **Single-track releases**: There is no pre-release/stable dual-track. Each package is released independently when ready.

### Build Order

Packages have a strict dependency order:

```
core-sdk -> plugins (external repo) -> viz-core -> vscode-ext
```

A breaking change in `core-sdk` may require coordinated releases across the chain.

---

## Version Numbering

All packages follow [Semantic Versioning](https://semver.org/):

- **MAJOR** -- breaking API/interface changes
- **MINOR** -- new features, backward-compatible
- **PATCH** -- bug fixes, backward-compatible

### Tag Format

Tags use the format `<package>@<version>`:

```
core-sdk@1.2.3
viz-core@2.0.0
vscode-ext@0.5.1
```

### Branch Format

Release and hotfix branches follow:

```
release/<package>@<version>
hotfix/<package>@<version>
```

Examples:

```
release/core-sdk@1.2.3
hotfix/vscode-ext@0.5.2
```

---

## Workflow Overview

| Workflow                                | Trigger                                   | Purpose                                                                          |
| --------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------- |
| [`prepareRelease.yml`][wf-prepare]      | Manual (`workflow_dispatch`)              | Creates a release branch, bumps version, generates changelog, opens PR to `main` |
| [`releasePackage.yml`][wf-release]      | Auto (merged release/hotfix PR) or manual | Runs full pipeline: detect, validate, build, test, tag, release, notify          |
| [`tagAndRelease.yml`][wf-tag]           | Called by `releasePackage.yml`            | Reusable: creates git tag and GitHub Release (changelog only, no artifacts).     |
| [`publishVSCode.yml`][wf-vscode]        | Called by `releasePackage.yml` or manual  | Publishes VSIX to VS Code Marketplace. Gated by `VSCE_PERSONAL_ACCESS_TOKEN`.    |
| [`publishOpenVSX.yml`][wf-openvsx]      | Called by `releasePackage.yml` or manual  | Publishes VSIX to OpenVSX Registry. Gated by `OVSX_PAT`.                         |
| [`onPluginsRelease.yml`][wf-plugins]    | `repository_dispatch` from plugins repo   | Handles notification that plugins repo has released.                             |
| [`generateChangelog.yml`][wf-changelog] | Called by `prepareRelease.yml`            | Reusable changelog generation from commit history                                |

---

## Workflow Architecture

![Workflow architecture sequence diagram showing the full release pipeline from Prepare Release through tagging and downstream notification](images/workflow-architecture.png)

### Cross-Repo Dispatch Flow

## ![Cross-repo dispatch flow between visualizer and plugins repos via repository_dispatch events](images/cross-repo-dispatch-flow.png)

## Releasing a Package

### Step 1: Prepare Release (~5 min)

1. Go to **Actions** > **Prepare Release** workflow.
2. Click **Run workflow**.
3. Select inputs:
   - **package**: `core-sdk`, `viz-core`, or `vscode-ext`
   - **bump-type**: `patch`, `minor`, or `major`
   - **custom-version** (optional): Override the automatic version bump
4. Click **Run workflow**.

The workflow will:

- Create branch `release/<package>@<new-version>` from `main`
- Bump the version in the package's `package.json`
- Generate a CHANGELOG entry
- Open a PR targeting `main`

### Step 2: Review PR

1. Open the PR created by `svc-idee-bot`.
2. Verify:
   - [ ] Version in `package.json` is correct
   - [ ] CHANGELOG entry accurately reflects changes since last release
   - [ ] No unintended file changes
3. Edit the CHANGELOG if needed -- add missing items or clarify descriptions.

### Step 3: Merge PR

Merge the PR to `main`. This automatically triggers `releasePackage.yml`.

> **Do not squash merge release PRs.** Use a regular merge commit so the release branch history is preserved.

### Step 4: Monitor Pipeline

Watch the `releasePackage.yml` run in the Actions tab. The pipeline stages are:

```
Detect Package -> Validate Version -> Build + Test -> E2E (VS Code + web) -> Tag + Release -> [Marketplace Publish if vscode-ext] -> [npm Publish] -> [Notify Downstream]
```

**E2E gates.** Every release, for any package, must pass both suites before it is tagged or
published. `core-sdk` and `viz-core` reach users through the extension and the web SDK, and both
suites build them from the release commit, so they test what ships.

| Suite                           | What it runs against                          |
| ------------------------------- | --------------------------------------------- |
| VS Code suite (`vscodeE2E.yml`) | The packaged VSIX the build job made          |
| Web engine suite (`webE2E.yml`) | The web adapter built from the release commit |

The VS Code suite runs under a virtual display on the runner, so no window shows. If either E2E
job fails or does not run, the tag, the release and every publish job are skipped. A dry run
still runs the E2E jobs, then stops before tagging.

**The VS Code suite is not pinned.** It runs against the latest VS Code `stable` and the latest
`salesforcedx-vscode-core` from the marketplace. So a new VS Code or core extension release can
fail it, and block a release of any package, even one that did not change. Re-running does not help.
To unblock:

1. Check the failure is the new VS Code, not the change. Run the suite locally with
   `E2E_VSCODE_VERSION=<last good version, e.g. 1.142.0> npm run test:e2e:vscode`. For the core
   extension, use `E2E_CORE_VERSION=<version>`.
2. Pin it for the release. In `releasePackage.yml`, add `vscode-version: '<last good version>'`
   under `vscode-e2e.with`.
3. Fix the suite for the new version (usually a workbench selector). Then remove the pin.

### Step 5: Verify Release

After the pipeline completes:

1. Check **Releases** in the GitHub sidebar -- a new release should appear with tag `<package>@<version>` and full changelog as the release notes.
2. Verify the tag exists: `git fetch --tags && git tag -l '<package>@*'`
3. For `core-sdk`: verify the `repository_dispatch` was sent to the plugins repo (check plugins repo Actions for a triggered workflow).
4. For `vscode-ext`: verify the VS Code Marketplace and OpenVSX publish jobs succeeded (or were skipped if secrets are not configured).

---

## Coordinated Multi-Package Release

When a change spans multiple packages (e.g., a new core-sdk API used by viz-core), releases must follow the build order:

```
1. core-sdk  -->  2. plugins (external)  -->  3. viz-core  -->  4. vscode-ext
```

### Full Coordination Flow

1. **Release `core-sdk`** following the steps above.
2. **Wait for plugins repo PR**. The `core-sdk` release dispatches to the plugins repo, which auto-creates a PR updating the `peerDependency` version. Review and merge that PR in the plugins repo.
3. **Release plugins** (in the plugins repo). This dispatches back to the visualizer repo via `onPluginsRelease.yml`.
4. **Review auto-created PRs** in the visualizer repo for `viz-core` and/or `vscode-ext`.
5. **Release `viz-core`** if it has changes or updated dependencies.
6. **Release `vscode-ext`** last, as it depends on all upstream packages.

> Not every release requires the full chain. If a change is isolated to `vscode-ext`, only that package needs releasing.

### Dependency Table

| When releasing...  | Downstream action                                                 |
| ------------------ | ----------------------------------------------------------------- |
| `core-sdk`         | Dispatch to plugins repo (auto)                                   |
| plugins (external) | Dispatch to visualizer repo (auto), PRs for viz-core + vscode-ext |
| `viz-core`         | No automatic dispatch                                             |
| `vscode-ext`       | No automatic dispatch                                             |

---

## Post-Release

1. **Communicate the release** to the team -- share the GitHub Release link.
2. **Monitor for issues** -- watch for bug reports related to the new release.
3. **Update downstream consumers** -- if releasing `core-sdk` or `viz-core`, ensure dependent packages are updated (automated PRs help here).

---

## Special Cases

- **Hotfixes**: For critical post-release bugs, see the [Hotfix Guide](./hotfixes.md).
- **Reverting a release**: See [Troubleshooting -- Undo a Release](./troubleshooting.md#undo-a-release).

---

## Troubleshooting

See the [Troubleshooting Guide](./troubleshooting.md) for common issues:

- Version mismatch errors
- Tag conflicts
- Cross-repo dispatch failures
- Build failures with `file:` dependencies

---

<!-- Workflow reference links -->

[wf-prepare]: ../.github/workflows/prepareRelease.yml
[wf-release]: ../.github/workflows/releasePackage.yml
[wf-tag]: ../.github/workflows/tagAndRelease.yml
[wf-vscode]: ../.github/workflows/publishVSCode.yml
[wf-openvsx]: ../.github/workflows/publishOpenVSX.yml
[wf-plugins]: ../.github/workflows/onPluginsRelease.yml
[wf-changelog]: ../.github/workflows/generateChangelog.yml
