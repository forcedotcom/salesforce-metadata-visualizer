---
name: deps-sync
description: >-
  Read-only drift report, plus confirmation-gated bump PRs, for the dependency pins
  that tie the Metadata Visualizer release chain together: the plugins pin inside
  framework, the intra-monorepo core-sdk / viz-core ranges, the plugins repo's
  core-sdk peer range, and external consumers (sfdx-metadata-visualization-service).
  Answers "is anything stale after a release?", "which consumers still need a bump?",
  "bump the plugins pin", "sync deps", "dependency drift". Use after any release
  (the release pipeline's downstream notify is disabled, so nobody else does this)
  and before cutting viz-core.
---

# deps-sync

The release pipeline does **not** propagate versions: `notify-downstream` is `if: false`
and the plugins repo's `plugins-released` dispatch is disabled. So after any release, pins
silently go stale. This skill finds the drift and, only on confirmation, prepares the
bump. Companion to the `release` skill (which owns cutting the release itself).

## Safety posture

- Step 1 and 2 are read-only. Nothing is edited, committed or pushed without a confirmed plan.
- Bumps are ordinary feature PRs (`chore(deps): ...` with a `W-xxxxxxx` in the title and
  `@W-xxxxxxx@` in the body). Hand commit/push/PR to the `commit-push` agent.
- Never edit another repo's checkout in place; use a worktree off its `origin/main`.
- A pin bump is not a release. Do not dispatch release workflows from here; route that to `release`.

## The pin map

Dependency direction: core-sdk <- framework (`viz-core`) <- vscode-ext / web-adapter. Plugins
sit between core-sdk and viz-core.

| Pin (file, field) | Points at | Who bumps it |
|---|---|---|
| `packages/framework/package.json` `dependencies["@salesforce/metadata-core-sdk"]` | core-sdk | `scripts/prepare-release.js` on a core-sdk release |
| same file, `dependencies["@salesforce/metadata-plugins"]` | plugins (external repo) | **Manual** (nothing automates it), done on the viz-core release branch |
| `packages/visualizer-vscode-ext` and `packages/visualizer-web-adapter` `dependencies["@salesforce/metadata-core-sdk"]` | core-sdk | `prepare-release.js` on a core-sdk release |
| same two files, `dependencies["@salesforce/metadata-visualizer-core"]` | viz-core | `prepare-release.js` on a viz-core release |
| plugins repo `package.json` `peerDependencies` and `devDependencies` `["@salesforce/metadata-core-sdk"]` | core-sdk | **Manual**, in `salesforce-metadata-plugins` |
| `sfdx-metadata-visualization-service/package.json` `["@salesforce/metadata-core-sdk"]`, `["@salesforce/metadata-visualizer-web"]` | core-sdk, web | **Manual**, in that repo |
| root `package-lock.json` | all workspace versions | **Manual** (`npm install --package-lock-only`); the script never updates it |

Not pin-based (nothing to bump, but know it): Codey Studio consumes the service as a container
image, and the AFV extension consumes the visualizer as the published VSIX. Mention them in the
report as "picks up via image/VSIX rebuild", not as drift. The old `metadata-visualizer-service`
directory in the workspace is a stale predecessor; ignore it.

Re-read the files rather than trusting this table: if a pin has moved or a new consumer
appeared, the live files win and the gap goes in the report.

## Step 1: Gather versions (read-only)

```bash
# Published truth
npm view @salesforce/metadata-core-sdk version
npm view @salesforce/metadata-visualizer-core version
npm view @salesforce/metadata-visualizer-web version
npm view @salesforce/metadata-plugins version
# Monorepo pins on origin/main
git -C <viz-repo> fetch origin main -q
git -C <viz-repo> show origin/main:packages/framework/package.json | jq '.dependencies'
git -C <viz-repo> show origin/main:packages/visualizer-vscode-ext/package.json | jq '.dependencies'
git -C <viz-repo> show origin/main:packages/visualizer-web-adapter/package.json | jq '.dependencies'
# Consumers on their origin/main (fetch first; do not read a stale checkout)
git -C <plugins-repo> show origin/main:package.json | jq '.peerDependencies, .devDependencies["@salesforce/metadata-core-sdk"]'
git -C <service-repo> show origin/main:package.json | jq '.dependencies'
# Is the lockfile in step with package.json versions?
jq -r '.packages | to_entries[] | select(.key|startswith("packages/")) | "\(.key) \(.value.version)"' package-lock.json
```

Use `gh api repos/<org>/<repo>/contents/package.json` if a repo is not checked out locally.

## Step 2: Classify drift

A caret range `^X.Y.Z` is "satisfied" while the published version is the same major. Report:

| Level | Condition | Meaning |
|---|---|---|
| **BLOCKER** | A pin range cannot resolve on npm (points at an unpublished version) or the published major is above the pin's major | Install/build breaks or ships against a stale major |
| **STALE** | Same major but pin minimum is behind the published version, and the gap contains features/fixes the consumer needs (check the dependency's CHANGELOG) | Works, but the consumer misses releases; floor should be raised |
| **INFO** | Same major, small gap, nothing needed | Caret still resolves to latest on fresh install; lockfile may pin older |
| **OK** | Pin minimum equals published | Nothing to do |

Specific checks:

- **Plugins into viz-core:** plugins published version vs `framework` pin. A newer plugins
  release not in the pin means the next `viz-core` ships stale plugins. This is the most
  common real drift (example seen: plugins 1.16.0 published, framework pin `^1.15.0`).
- **core-sdk floor in plugins:** the plugins repo declares core-sdk as a peer range; if the
  plugins use a newer core-sdk API (new `WebviewMessageType`, vibe-edit hooks) the peer floor
  must be raised or plugin consumers get runtime failures. Check by comparing plugin imports
  with core-sdk's changelog since the pinned version.
- **Service pins:** `sfdx-metadata-visualization-service` must carry the released web adapter
  and core-sdk; mismatch between the two is a bug, since the adapter resolves its own core-sdk.
- **Lockfile skew:** workspace versions in `package-lock.json` differing from each package's
  `package.json` (a recurring miss on release PRs).
- **Intra-repo skew:** vscode-ext and web-adapter must agree on core-sdk and viz-core ranges.

Output one table: pin, current, published, level, suggested action. Lead with BLOCKERs.

## Step 3: Plan and apply (confirmation-gated)

For each STALE/BLOCKER row the user approves:

1. Create a worktree off the target repo's `origin/main`.
2. Edit only the pin (and the lockfile via `npm install --package-lock-only` where that repo
   uses npm; never hand-edit a lockfile). Keep the diff to the dependency lines.
3. Run that repo's verification (`npm run verify` in this monorepo; the service repo's own test
   command). A bump that breaks the build is a finding, not something to force through.
4. Hand commit, push and PR to `commit-push`: title `chore(deps): bump <dep> to ^X.Y.Z (W-xxxxxxx)`,
   body with `@W-xxxxxxx@`, listing the drift row it fixes. Ask the user for the work item if none
   was given; do not invent one.
5. Order matters: bump upstream-first (core-sdk -> plugins -> viz-core -> hosts) and wait for each
   to merge/publish before the next if the next resolves against it.

The plugins pin inside `framework` is special: it normally rides on the `viz-core` release
branch (see `release` step 3c) rather than a separate PR. Prefer that unless the user wants it
on `main` ahead of a release.

## Step 4: Report

Close with: drift table, what was changed (PR links), what was deliberately left, and a note for
the wiki page `concepts/release-cycle-and-dependency-graph.md` if a pin or consumer was missing
from this skill's map.
