---
name: author-visualizer-framework-code
description: Guide to writing code in the salesforce-metadata-visualizer monorepo (the core-sdk, framework, VS Code extension, and web adapter that host the visualization plugins). Use when changing contracts/types, orchestration, the extension, or the host-plugin protocol. Targets the repo at salesforce-metadata-visualizer/.
---

# Author Code in the Metadata Visualizer Framework

Guide for making changes in the **`salesforce-metadata-visualizer`** monorepo — the SDK, framework, and host adapters that the `salesforce-metadata-plugins` plugins plug into.

**Applies to:** the repository whose root `package.json` name is `salesforce-metadata-visualizer-workspace` (npm workspaces, `packages/*`). If you are editing plugins instead, use the `author-metadata-plugin` skill. Read this repo's `CLAUDE.md` first — it is the source of truth; this skill is the actionable layer on top.

## Step 0 — Put the change in the right package

The monorepo has four packages with a **strict one-directional dependency chain**:

```
core-sdk  ←  framework  ←  visualizer-vscode-ext
                       ←  visualizer-web-adapter
```

Decide where your change belongs:

| Put it in… | When the change is about… | Key files |
| --- | --- | --- |
| `packages/core-sdk` (`@salesforce/metadata-core-sdk`) | Contracts, shared types, platform abstractions, design tokens, message types | `src/sdk/contracts/`, `src/sdk/abstractions/`, `src/sdk/webviewMessageTypes.ts`, `src/sdk/design-system/` |
| `packages/framework` (`@salesforce/metadata-visualizer-core`) | Platform-agnostic orchestration: loading/validating plugins, running a visualization, error handling | `src/core/PluginManager.ts`, `VisualizationEngine.ts`, `ErrorManager.ts`, `HtmlVizGenerator.ts` |
| `packages/visualizer-vscode-ext` | VS Code-only glue: commands, webview panels, the VS Code platform adapter | `src/extension.ts`, `src/activation/`, `src/adapters/`, `src/visualization/` |
| `packages/visualizer-web-adapter` | Browser/HTTP host adapter (non-VS Code hosts) | `src/` |

Default to the **lowest** package that fully contains the change. Add to `core-sdk` only when both the framework and a host genuinely need it.

## Hard constraints

- **`core-sdk` and `framework` are platform-agnostic.** No `import 'vscode'`, no direct Node `fs`/`path`. Access the host through the abstractions: `IPlatformContext`, `IFileSystem`, `ILogger` (`packages/core-sdk/src/sdk/abstractions/`). Platform-specific code lives only in `visualizer-vscode-ext` / `visualizer-web-adapter`.
- **Never import "upward."** `core-sdk` must not import `framework`; `framework` must not import either host package. Imports flow down the chain only.
- **ESM throughout.** Relative imports in `.ts` carry `.js` extensions (`./PluginManager.js`); `import`/`export`, never `require`/`module.exports`.

## Adding or changing a contract (core-sdk)

Contracts and abstractions are the plugin-facing API — treat changes here as high-blast-radius.

1. Add/modify the interface under `src/sdk/contracts/` or `src/sdk/abstractions/`, prefixed `I` (e.g. `IVisualizationPlugin`, `IPlatformContext`, `IMetadataParser`).
2. Re-export it from the package entry (`packages/core-sdk/src/index.ts`) so consumers import from `@salesforce/metadata-core-sdk`, not deep paths.
3. **Assume it is a breaking change for plugins.** Changing `IVisualizationPlugin`, `IMetadataParser`, or the shared types ripples into the separate `salesforce-metadata-plugins` repo. Bump the version and follow the cross-repo release/coordination steps in `CLAUDE.md` (per-package tags like `core-sdk@1.2.3`; the visualizer repo's release can dispatch a peerDependency-bump PR to the plugins repo). Prefer additive/optional changes over breaking ones.

## Host–plugin protocol (webview messages)

When touching how the host talks to a plugin webview, the message contract lives in `packages/core-sdk/src/sdk/webviewMessageTypes.ts`. Key message types:

- `REQUEST_PLUGIN_DATA` / `PLUGIN_DATA_RESPONSE` — initial data fetch (the plugin's `getPluginData()` round-trip).
- `PLUGIN_DATA_UPDATE` — host pushes fresh data on file change; the plugin bootstrap re-renders automatically.
- `PLUGIN_ERROR` — plugin reports a runtime/render error back to the host.

Keep both sides in sync: the host side here and the consumer side in the plugins repo's `src/shared/bootstrap/createPluginApp.tsx`. Changing a payload shape is a contract change — see the section above.

## Build — order matters

The dependency chain dictates build order; `npm run build` (runs across workspaces) handles it, but for targeted builds go `core-sdk → framework → host`:

```bash
npm run build:core-sdk
npm run build:framework
npm run build:visualizer        # visualizer-vscode-ext
npm run build:web-adapter
npm run build                   # all workspaces, in dependency order
npm run watch                   # watch all packages
```

## Test

Jest runs as a **multi-project** config (one project per package). Tests live in `__tests__/` or `*.test.ts` next to source. The config maps `@salesforce/metadata-core-sdk` to the local source, so framework/extension tests see your in-progress SDK changes without a rebuild.

```bash
npm test                  # all projects
npm run test:core-sdk     # jest --selectProjects core-sdk
npm run test:framework    # jest --selectProjects framework
npm run test:visualizer   # jest --selectProjects visualizer-vscode-ext
npm run test:web-adapter  # jest --selectProjects visualizer-web-adapter
npm run test:coverage     # with coverage
```

For VS Code-host edits, the e2e/automation suite runs via `npm run automation-test` (script under `packages/visualizer-vscode-ext/scripts/`).

## Conventions (enforced)

- **BSD-3 license header** on every `.ts`/`.tsx` file (same block as the rest of the repo; ESLint `header/header` errors without it).
- **No `any`** in source (ESLint error); strict TS; `===` not `==`; `const`/`let` not `var`.
- ESM `.js` import extensions in `.ts`.
- Prettier: 100 print width, 2-space indent, single quotes, trailing commas (`es5`).
- Commits: conventional commits scoped to the package, e.g. `feat(core-sdk): add ...`, `fix(framework): ...`, `test(visualizer): ...`. PR title `W-XXXXXXXX: <description>`; PR body includes `@W-XXXXXXXX@`.

## Verify

```bash
npm run lint        # eslint .
npm run typecheck   # tsc --noEmit across workspaces
npm run build       # build all packages in dependency order
npm test            # jest (all projects)
npm run verify      # lint + typecheck + build + test + automation-test (the full gate)
npm run package:visualizer   # build the VSIX to smoke-test the extension
```

Then run the existing **`/pr-review`** skill on your branch — it enforces this repo's dependency direction, ESM rules, platform-agnostic constraints, and test expectations. Re-read `CLAUDE.md` for the visualization modes, webview architecture, error/feature-flag systems, and release pipeline.
