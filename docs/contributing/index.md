---
sidebar_position: 1
title: Contributing
---

# Contributing

How changes get from your machine into a release. This repo is trunk-based, uses
Conventional Commits, and gates every PR behind CI.

## Branch model — trunk-based

`main` is the single long-lived branch; everything merges into it.

```mermaid
flowchart LR
  F["feature/*"] -- "squash merge" --> M["main"]
  R["release/&lt;package&gt;@&lt;version&gt;"] -- "release prep" --> M
  H["hotfix/&lt;package&gt;@&lt;version&gt;<br/>(from a release tag)"] -- "critical fixes" --> M
```

- `feature/*` → `main` (squash merge)
- `release/<package>@<version>` → `main` (release preparation)
- `hotfix/<package>@<version>` from a release tag → `main`
- Branch protection on `main`: required approvals + status checks.

:::warning `main`, not `master`
The default branch is **`main`**. Some older tooling referenced `master`; that's
wrong for this repo.
:::

## Commits & PRs

- **Conventional Commits**, enforced by commitlint (`@commitlint/config-conventional`)
  via the `commit-msg` git hook.
- **PR title:** `W-<id>: <description>`. **PR body** references the work item as
  `@W-XXXXXXXX@`. Validated by `validate-pr.yml`.
- **Squash-merge only.**
- A **CLA** is required (see `CONTRIBUTING.md`).
- Unit tests are required for behavior changes — but there is **no coverage
  threshold**; tests are judged qualitatively in review.

## Git hooks (husky + lint-staged)

Installed by the root `prepare` script on `npm install`:

| Hook         | Runs                                                                                           |
| ------------ | ---------------------------------------------------------------------------------------------- |
| `commit-msg` | commitlint                                                                                     |
| `pre-commit` | lint-staged — `*.ts` → `eslint --fix` + `prettier --write`; `*.{json,md}` → `prettier --write` |
| `pre-push`   | `npm test` (with `--bail`)                                                                     |

## CI gates

The primary CI is `commit.yml` (runs on push/PR to `main`):

```mermaid
flowchart LR
  CQ["Code Quality<br/>lint + typecheck"] --> UT["Unit Tests<br/>Linux + Windows"]
  UT --> BLD["Build"]
  BLD --> E2E["E2E"]
  VP["validate-pr.yml<br/>PR title / work item"]
```

Reproduce it locally before pushing:

```bash
npm run verify     # lint + typecheck + build + test + automation-test
```

The **dependency-direction boundaries** are enforced mechanically by
`architecture.test` in each package (`src/__tests__/architecture.test.ts`), the
**BSD-3-Clause header** and ESM/CommonJS rules are ESLint-enforced, and the
**PR-title/work-item format** is validated by `validate-pr.yml`. These gates are
bypass-proof — you can't merge around them.

## Release pipeline

Releases are **per-package** with per-package tags.

- **Tag naming:** `<package>@<version>` — e.g. `core-sdk@1.2.3`, `viz-core@1.2.3`,
  `vscode-ext@1.2.3`; betas like `core-sdk@1.2.3-beta.1`.
- **Build/publish order (strict):** `core-sdk → plugins (external) → viz-core → vscode-ext`.
- **Phased rollout:** currently **Phase D** — all `file:` deps removed; every
  package references npm registry versions.

### Release scripts & workflows

- `scripts/prepare-release.js` — `--package --bump --version`; bumps the version,
  cascades the core-sdk version into downstream deps, generates the changelog.
  (Note: `scripts/detect-changes.js` does **not** exist — change detection is
  inline in `releasePackage.yml`.)
- `prepareRelease.yml` — creates a `release/*` branch with the version bump + CHANGELOG.
- `releasePackage.yml` — the full pipeline: validate, build, test, tag, GitHub
  Release, publish to VS Code Marketplace + Open VSX (vscode-ext), npm publish
  (when enabled).
- `publishVSCode.yml` / `publishOpenVSX.yml` — reusable marketplace publishers.
- `onPluginsRelease.yml` — receives a dispatch from the plugins repo to open update PRs.
- `generateChangelog.yml`, `tagAndRelease.yml` — reusable sub-workflows.

Marketplace publishing needs `VSCE_PERSONAL_ACCESS_TOKEN` (VS Code) and
`IDEE_OVSX_PAT` (Open VSX), managed as repo secrets — see
[Request Access](../getting-started/request-access.md).

## Using the agentic workflow

The team ships most changes through the [in-repo agent workflow](../agentic-development/in-repo-workflow.md)
(Intake → Plan → Build → Review → PR). It bakes the conventions above into the
`viz-planner` / `viz-executor` / `viz-reviewer` subagents and the `/pr-description`
command.
