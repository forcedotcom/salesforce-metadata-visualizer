# Release Skills Guide

This guide provides an overview of the 4 release automation skills that work together to manage the metadata-visualizer monorepo release pipeline.

## The 4 Release Skills

### 1. prepare-release

**Purpose:** Detects changes since last release, generates changelogs, and bumps versions according to semantic versioning rules.

**When to use:** At the start of a release cycle to identify what has changed and determine version bumps.

**Output:** Updated package versions, generated changelog entries.

### 2. detect-dependent-changes

**Purpose:** Analyzes version bump impact across dependent packages and suggests appropriate version increments.

**When to use:** After prepare-release to cascade version changes through the monorepo dependency tree.

**Output:** Recommended version bumps for dependent packages.

### 3. validate-release

**Purpose:** Pre-release checklist that validates all required steps before publishing packages.

**When to use:** Before executing the release to ensure the repository is in a valid state.

**Output:** Validation report, approval to proceed with release.

### 4. release-packages

**Purpose:** Builds, tests, tags releases, and publishes packages to npm and VS Code Marketplace.

**When to use:** Final step to publish the release to all distribution channels.

**Output:** Published packages, git tags, release artifacts.

## Release Workflow

1. **prepare-release** → Determine version changes
2. **detect-dependent-changes** → Cascade changes through dependencies
3. **validate-release** → Verify release readiness
4. **release-packages** → Publish to all channels

## Monorepo Structure

This monorepo contains the following packages:

- `packages/core-sdk/` - Shared contracts, types, utilities
- `packages/framework/` - Plugin lifecycle and visualization engine
- `packages/visualizer-vscode-ext/` - VS Code extension
- `packages/visualizer-web-adapter/` - Web SDK for HTTP environments

Each package has its own version, managed by the release skills.
