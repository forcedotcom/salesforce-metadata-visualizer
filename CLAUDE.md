# Salesforce Metadata Visualizer

## Overview

Monorepo providing a VS Code extension for visualizing Salesforce metadata files (flows, objects, flexipages, permission sets) as interactive diagrams.

## Monorepo Structure

```
packages/
  core-sdk/          # Shared contracts, types, utilities (no framework/vscode deps)
  framework/         # Plugin lifecycle management, visualization engine (platform-agnostic)
  visualizer-vscode-ext/  # VS Code extension (platform adapter)
  previewer-vscode-ext/   # Preview extension (minimal)
```

**Dependency direction:** core-sdk <- framework <- vscode-ext. Architecture tests enforce no cross-package violations.

## Key Interfaces (core-sdk)

- `IVisualizationPlugin` — Plugin contract: `getMetadataPluginInfo()`, `parser`, `canHandle()`, `initialize()`, `dispose()`
- `IMetadataParser<T>` — Parser contract: `parse(content, context)`
- `IPlatformContext` — Platform abstraction: `fileSystem`, `logger`, `telemetry`, `reactBuildsBasePath`, optional `pluginSettings`
- `MetadataPluginInfo` — Plugin metadata: `id`, `name`, `author`, `filePatterns`, `priority`
- `PluginConfig` — Config passed to `getAllVisualizers()`: `pluginSettings?: Record<string, unknown>`

## Plugin Lifecycle

1. VS Code extension calls `initializeFramework()` with extension context
2. Reads `salesforce.metadataVisualizer.advanced` settings via `VisualizerConfigStore`
3. Creates `VisualizerPlatformContext` (implements `IPlatformContext`)
4. `PluginManager.loadPlugins()` calls `getAllVisualizers(config?)` from plugins repo
5. Each plugin is validated (metadata, parser, canHandle), initialized, and registered
6. `VSCodeVisualizationEngine` handles file-to-plugin matching and rendering

## Feature Flag System

Plugins can be disabled via user settings.json:

```json
"salesforce.metadataVisualizer.advanced": {
  "flow.enabled": false
}
```

All plugins are enabled by default (opt-out pattern). The plugins repo owns filtering via `getAllVisualizers()` accepting optional `PluginConfig`. Keys use `<pluginId>.enabled` format.

## Configuration

- `VisualizerConfigStore` reads from `salesforce.metadataVisualizer.*` VS Code settings
- `autoLoadVisualization` — auto-open visualization when switching files
- `advanced` — object with plugin feature flags and other advanced settings

## Plugins Repo

External repo (`salesforce-metadata-plugins`) consumed via `file:` dependency. Exports `getAllVisualizers()` which returns `IVisualizationPlugin[]`.

## Build & Test

```bash
# Build (order matters due to dependencies)
cd packages/core-sdk && npm run build
cd packages/framework && npm run build
cd packages/visualizer-vscode-ext && npm run build

# Test
cd packages/framework && npm test
cd packages/core-sdk && npm test
```

## Conventions

- All source uses ESM-style `.js` extensions in imports (TypeScript)
- Both repos have `"type": "module"` in package.json — all `.js` files are ESM. Use `import`/`export`, NOT `require()`/`module.exports`. Scripts must use ESM imports (e.g., `import { readFileSync } from 'fs'`).
- BSD 3-Clause license header on all source files
- Plugin IDs must match folder names in the plugins repo
- Platform-agnostic code must not import `vscode` or Node `fs` directly

## Release Pipeline

### Branch Model — Trunk-Based

- `main` — single long-lived branch (all development merges here)
- `feature/*` -> `main` (squash merge)
- `release/<package>@<version>` -> `main` (release preparation)
- `hotfix/<package>@<version>` from release tag -> `main` (critical fixes)
- Branch protection on `main`: 1-2 approvals, status checks required

### Tag Naming (monorepo per-package tags)

- `core-sdk@1.2.3`, `viz-core@1.2.3`, `vscode-ext@1.2.3`
- Beta: `core-sdk@1.2.3-beta.1`

### Build/Publish Order (strict)

```
core-sdk -> plugins (external repo) -> viz-core -> vscode-ext
```

### Phased Rollout

- **Phase A:** GitHub Releases only. `file:` deps for builds. npm-publish and marketplace-publish steps exist in workflows but are skipped.
- **Phase B (Now):** npm publishing enabled (`NPM_PUBLISHING_ENABLED=true`). `prepare-release.js` swaps `file:` -> npm caret ranges on release branches. VS Code Marketplace + OpenVSX publishing active.
- **Phase C:** CTC integration for marketplace publishing (when required).
- **Phase D (Future):** Remove `file:` deps entirely.

### Release Scripts

- `scripts/prepare-release.js` — Bump version, swap `file:` deps to npm caret ranges on release branches, generate changelog.
- `scripts/detect-changes.js` — Detect which packages changed since last release tag (future improvement)

### `file:` Dependency Handling

`file:` deps are kept on `main` for local development. During releases, `prepare-release.js` swaps them to npm caret ranges (e.g., `^1.0.0`) on the release branch. They'll be removed entirely in Phase D.

### Key Workflows

- `prepareRelease.yml` — Creates release branch from `main` with version bump + CHANGELOG
- `releasePackage.yml` — Full pipeline: validate, build, test, tag, GitHub Release (changelog only), publish to VS Code Marketplace + OpenVSX (vscode-ext), npm publish (when enabled), notify downstream
- `publishVSCode.yml` — Reusable workflow to publish VSIX to VS Code Marketplace (called inline by releasePackage or manually via workflow_dispatch)
- `publishOpenVSX.yml` — Reusable workflow to publish VSIX to OpenVSX (called inline by releasePackage or manually via workflow_dispatch)
- `onPluginsRelease.yml` — Receives `repository_dispatch` from plugins, creates PRs (Phase A — active)
- `generateChangelog.yml`, `tagAndRelease.yml` — Reusable sub-workflows

### Cross-Repo Coordination (Phase A — active now)

- When `core-sdk` is released, `releasePackage.yml` sends `repository_dispatch` to plugins repo to auto-create a PR updating peerDependency version
- When plugins is released, `onPluginsRelease.yml` receives dispatch and creates PRs for viz-core (if major) and vscode-ext (always)
- Coordination works with `file:` deps — only updates version metadata
- Uses `IDEE_GH_TOKEN` for `repository_dispatch` (already has `repo` scope)
