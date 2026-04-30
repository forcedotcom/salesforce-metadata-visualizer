---
name: update-changelog
description: Rewrite auto-generated CHANGELOG.md to user-friendly format after prepare-release runs. Detects single-package vs monorepo layout automatically.
---

# Update Changelog

Rewrite the latest auto-generated CHANGELOG section into a user-friendly format. The `prepareRelease.yml` workflow uses `TriPSs/conventional-changelog-action` which produces commit-level entries with hashes and CI noise. This skill curates that output into clean, user-facing release notes.

## Arguments

- `$ARGUMENTS` — Optional. For monorepo (visualizer), pass the package name (e.g., `core-sdk`, `framework`, `visualizer-vscode-ext`). Ignored for single-package repos.

## Workflow

### Step 1: Detect Repo Type

Check if this is a monorepo or single-package repo:

- If `packages/` directory exists AND contains subdirectories with their own `CHANGELOG.md` files → **monorepo** (salesforce-metadata-visualizer)
- Otherwise → **single-package** repo (salesforce-metadata-plugins)

### Step 2: Locate the CHANGELOG

**Single-package repo:**

- CHANGELOG path: `./CHANGELOG.md`
- Tag format: `v<version>` (e.g., `v1.0.1`)

**Monorepo:**

- If `$ARGUMENTS` is provided, use that as the package name
- If `$ARGUMENTS` is empty, ask the user which package to update. List available packages by checking which `packages/*/CHANGELOG.md` files exist.
- Map package name to directory:
  - `core-sdk` → `packages/core-sdk/`
  - `framework` → `packages/framework/`
  - `visualizer-vscode-ext` → `packages/visualizer-vscode-ext/`
  - `previewer-vscode-ext` → `packages/previewer-vscode-ext/`
- CHANGELOG path: `packages/<dir>/CHANGELOG.md`
- Tag format: `<package>@<version>` (e.g., `core-sdk@1.0.0`)

### Step 3: Read the CHANGELOG and Identify the Latest Section

1. Read the full CHANGELOG.md file
2. The latest version is the **first** `# X.Y.Z` header in the file
3. Everything from that header until the next `# X.Y.Z` header (or end of file) is the **latest section** — this is what we rewrite
4. Everything after the latest section is **preserved exactly as-is**

**Preamble requirement:** Every CHANGELOG must start with a preamble above the first version header:

```markdown
# Changelog

All notable changes to `<package-name>` will be documented in this file.
```

Use the actual package `name` from `package.json` (e.g., `@salesforce/metadata-visualizer-core`). For single-package repos, use the root `package.json` name. The `conventional-changelog-action` strips this preamble when regenerating — always restore it if missing. The preamble sits above everything else and is never tied to a specific version.

### Step 3.5: Recover Previous Version History

The `conventional-changelog-action` may overwrite the entire CHANGELOG when generating a new section, losing previously curated release notes. After identifying the latest section, check if prior version sections are missing from the file:

1. If the CHANGELOG contains only the latest version section (no prior `# X.Y.Z` headers below it), the previous history was likely overwritten.
2. Recover it by reading the CHANGELOG as it existed at the previous release tag:

**Single-package:**

```bash
git show v<previous-version>:CHANGELOG.md
```

**Monorepo:**

```bash
git show <package>@<previous-version>:packages/<dir>/CHANGELOG.md
```

3. Append the **full content** from the previous tag's CHANGELOG below the latest section being rewritten. This restores the complete reverse-chronological history.
4. If the previous tag has no CHANGELOG or the command fails, skip this step — it means this is the first release.

### Step 4: Read the Git Log for Context

Get the commit history for the version range to understand the actual changes:

**Single-package:**

```bash
# Find the previous version tag
git tag --sort=-v:refname | grep "^v" | head -5

# Get commits between previous tag and HEAD
git log v<previous-version>..HEAD --oneline
```

**Monorepo:**

```bash
# Find previous version tag for this package
git tag --sort=-v:refname | grep "^<package>@" | head -5

# Get commits scoped to this package's directory
git log <package>@<previous-version>..HEAD --oneline -- packages/<dir>/
```

Also read any changed source files if commit messages are unclear — use `git diff --stat` between tags to understand scope.

### Step 5: Classify Changes

For each commit, classify as one of:

**Include (user-facing):**

- **Added** — New features, new capabilities (`feat:` commits)
- **Fixed** — Bug fixes, error handling improvements (`fix:` commits)
- **Changed** — Modified behavior, updated dependencies with user impact, refactors that change UX

**Exclude (not user-facing):**

- CI/CD pipeline changes (workflow files, GitHub Actions)
- Lock file updates (`package-lock.json`)
- Config file changes (`.npmrc`, `.gitignore`, `.eslintrc`)
- Internal refactors with no user-visible change
- Documentation-only changes
- Test-only changes
- Build tooling changes

### Step 6: Verify Version Number

Check `package.json` (root for single-package, `packages/<dir>/package.json` for monorepo) to confirm the actual version number matches the CHANGELOG header. The conventional-changelog action sometimes auto-bumps incorrectly (e.g., generates `1.1.0` when it should be `1.0.1`). Fix the header if it doesn't match.

### Step 7: Write the Updated Section

Rewrite the latest section using this format:

```markdown
# <version>

## Added

- We added <concise description of what was added and why it matters>.

## Fixed

- We fixed <concise description of what was broken and how it's now resolved>.

## Changed

- We updated <concise description of what changed and the impact>.
```

**Writing rules:**

- Use "We" perspective: "We added...", "We fixed...", "We updated..."
- One bullet per logical change (group related commits into a single bullet)
- Concise but descriptive — 1 sentence per bullet, focus on user impact
- No commit hashes, no work item IDs, no PR numbers
- Omit empty sections entirely (if no fixes, skip `## Fixed`)
- Bold key terms where helpful for scannability (e.g., **FlexiPage Visualizer**)

### Step 8: Apply the Edit

Use the Edit tool to replace ONLY the latest version section in the CHANGELOG. If prior version history was recovered in Step 3.5, append it below the rewritten section. Preserve all existing previous sections exactly as they were. Always ensure the file begins with the `# Changelog` preamble from Step 3 — if it's missing, restore it. Do NOT commit the change.

### Step 9: Summary

Show the user:

1. Which CHANGELOG was updated and the version
2. The rewritten section content
3. A reminder to review before committing: "Please review the updated CHANGELOG.md. No changes have been committed."
