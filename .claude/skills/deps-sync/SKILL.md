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

> **WRITE skill.** Beyond detection it can commit, push and open PRs in OTHER repos
> (plugins, service, consumers). Detection is read-only by default. Every commit, every
> push and every PR creation is a separate explicit human "yes": approval of one step does
> not carry to the next. It never merges.

The release pipeline does **not** propagate versions: `notify-downstream` is `if: false`
and the plugins repo's `plugins-released` dispatch is disabled. So after any release, pins
silently go stale. This skill finds the drift and, only on confirmation, prepares the
bump. Release cutting itself is out of scope here: it is done by the `prepareRelease.yml` and `releasePackage.yml` workflows (and by the `release` skill once it is merged, PR #175).

## Safety posture

- Step 1 and 2 are read-only. Nothing is edited, committed or pushed without a confirmed plan.
- **STOP and ask before each side-effecting step** (commit, push, PR creation). Each needs its
  own explicit yes; a yes to one is not a yes to the next.
- Bumps are ordinary feature PRs (`chore(deps): ...` with a `W-xxxxxxx` in the title and
  `@W-xxxxxxx@` in the body). In this monorepo use the `raise-pr` skill; in other repos use
  plain `git` / `gh pr create` (the same confirm-each-step rule applies).
- Never edit another repo's checkout in place; use a worktree off its `origin/main`.
- A pin bump is not a release. Do not dispatch release workflows from here; route that to the release workflows (`prepareRelease.yml`, `releasePackage.yml`) or the `release` skill once merged.

## The pin map

Dependency direction: core-sdk <- framework (`viz-core`) <- vscode-ext / web-adapter. Plugins
sit between core-sdk and viz-core.

| Pin (file, field) | Points at | Who bumps it |
|---|---|---|
| `packages/framework/package.json` `dependencies["@salesforce/metadata-core-sdk"]` | core-sdk | `scripts/prepare-release.js` on a core-sdk release |
| same file, `dependencies["@salesforce/metadata-plugins"]` | plugins (external repo) | **Manual** (nothing automates it), done on the viz-core release branch |
| root `package.json` `devDependencies["@salesforce/metadata-plugins"]` | plugins | **Manual**; this is what `npm ci` installs, so it decides which plugins are copied into the VSIX. Separate field from the framework pin; keep both in step |
| `packages/visualizer-vscode-ext` and `packages/visualizer-web-adapter` `dependencies["@salesforce/metadata-core-sdk"]` | core-sdk | `prepare-release.js` on a core-sdk release |
| same two files, `dependencies["@salesforce/metadata-visualizer-core"]` | viz-core | `prepare-release.js` on a viz-core release |
| plugins repo `package.json` `peerDependencies` and `devDependencies` `["@salesforce/metadata-core-sdk"]` | core-sdk | **Manual**, in `salesforce-metadata-plugins` |
| `sfdx-metadata-visualization-service/package.json` `["@salesforce/metadata-core-sdk"]`, `["@salesforce/metadata-visualizer-web"]` | core-sdk, web | **Manual**, in that repo |
| root `package-lock.json` | all workspace versions | **Manual** (`npm install --package-lock-only`); the script never updates it |

`prepare-release.js` rewrites matching refs in `dependencies`, `devDependencies` and `peerDependencies` of the listed dependents (the table names the main field only).

Not pin-based (nothing to bump, but know it): Codey Studio consumes the service as a container
image, and the AFV extension consumes the visualizer as the published VSIX. Mention them in the
report as "picks up via image/VSIX rebuild", not as drift.

Re-read the files rather than trusting this table: if a pin has moved or a new consumer
appeared, the live files win and the gap goes in the report.

## Step 1: Gather versions (read-only)

Locate the repos first: `<viz-repo>` is this repository's root; `<plugins-repo>` and
`<service-repo>` are local clones of `forcedotcom/salesforce-metadata-plugins` and
`sfdx-metadata-visualization-service` (ask the user for their paths; if not cloned, use the
`gh api` form below). Fetch each one before reading.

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
git -C <viz-repo> show origin/main:package.json | jq '.devDependencies["@salesforce/metadata-plugins"]'
# Consumers on their origin/main (fetch each first; do not read a stale checkout)
git -C <plugins-repo> fetch origin main -q
git -C <service-repo> fetch origin main -q
git -C <plugins-repo> show origin/main:package.json | jq '.peerDependencies, .devDependencies["@salesforce/metadata-core-sdk"]'
git -C <service-repo> show origin/main:package.json | jq '.dependencies'
# Is the lockfile in step with package.json versions?
git -C <viz-repo> show origin/main:package-lock.json | jq -r '.packages | to_entries[] | select(.key|startswith("packages/")) | "\(.key) lock=\(.value.version) deps=\(.value.dependencies // {} | with_entries(select(.key|startswith("@salesforce/metadata-"))))"'
for p in core-sdk framework visualizer-vscode-ext visualizer-web-adapter; do
  git -C <viz-repo> show origin/main:packages/$p/package.json | jq -r --arg p "packages/$p" '"\($p) pkg=\(.version) deps=\(.dependencies // {} | with_entries(select(.key|startswith("@salesforce/metadata-"))))"'
done
```
Compare lock vs pkg version and the `@salesforce/metadata-*` ranges per package.

Use `gh api repos/<org>/<repo>/contents/package.json` if a repo is not checked out locally.

## Step 2: Classify drift

A caret range `^X.Y.Z` is "satisfied" while the published version is the same major. Report:

| Level | Condition | Meaning |
|---|---|---|
| **BLOCKER** | A pin range cannot resolve on npm (points at an unpublished version) or the published major is above the pin's major | Install/build breaks or ships against a stale major |
| **STALE** | Same major but pin minimum is behind the published version, and the dependency's `CHANGELOG.md` has entries between the pinned and published versions (`npm view <dep> versions` plus the changelog on its repo). Hard rule: pin minimum below published AND changelog entries for the gap = STALE; no entries (or only chore/docs) = INFO | Works, but the consumer misses releases; floor should be raised |
| **INFO** | Same major, small gap, nothing needed | Caret still resolves to latest on fresh install; lockfile may pin older |
| **OK** | Pin minimum equals published | Nothing to do |

Specific checks:

- **Plugins into viz-core:** plugins published version vs `framework` pin. A newer plugins
  release not in the pin means the next `viz-core` ships stale plugins. Also compare the
  root `devDependencies` pin: it drives what the VSIX embeds, so it must equal the framework pin.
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

0. **STOP and ask** for approval of this row's plan before touching anything.
1. Create a worktree off the target repo's `origin/main`.
2. Edit only the pin (and the lockfile via `npm install --package-lock-only` where that repo
   uses npm; never hand-edit a lockfile). Keep the diff to the dependency lines.
3. Run that repo's verification (`npm run verify` in this monorepo; the service repo's own test
   command). A bump that breaks the build is a finding, not something to force through.
4. **STOP and ask before each of commit, push and PR creation** (three separate approvals; never batch them). Use `raise-pr` here or plain git/gh elsewhere. PR title `chore(deps): bump <dep> to ^X.Y.Z (W-xxxxxxx)`,
   body with `@W-xxxxxxx@`, listing the drift row it fixes. Ask the user for the work item if none
   was given; do not invent one.
5. Order matters: bump upstream-first (core-sdk -> plugins -> viz-core -> hosts) and wait for each
   to merge/publish before the next if the next resolves against it.

The plugins pin inside `framework` is special: it normally rides on the `viz-core` release
branch (see the release workflows / `release` skill step 3c once merged) rather than a separate PR. Prefer that unless the user wants it
on `main` ahead of a release.

## Step 4: Report

Close with: drift table, what was changed (PR links), what was deliberately left, and a note
if a pin or consumer was missing from this skill's map, so the map can be updated.
