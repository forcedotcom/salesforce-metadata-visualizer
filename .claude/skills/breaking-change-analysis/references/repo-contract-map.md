# Repo contract map (breaking-change analysis KB)

Navigation map for the breaking-change skill. It answers "how does this repo function and **where does the consumer-facing surface live**" so the analysis reads a handful of known files instead of grepping the tree. Trust this map; only fall back to searching when the diff touches a path this map doesn't cover. The skill never edits this map — it reports uncovered paths as a follow-up, and a developer extends the map by hand.

Paths are the **source of truth** (what you edit); the shipped `.d.ts` is generated from them. For subpath exports, `package.json` `exports` is authoritative — read it, don't guess a `src/` path.

## How the repo functions (1 paragraph)

Four packages, one direction: `core-sdk ← framework ← { visualizer-vscode-ext, visualizer-web-adapter }`. `core-sdk` holds the contracts/types + the postMessage envelope + the vibe-edit React UI. `framework` (published as `@salesforce/metadata-visualizer-core`) is the platform-agnostic engine. `visualizer-web-adapter` (`@salesforce/metadata-visualizer-web`) is a thin HTTP wrapper over the framework for web hosts. `visualizer-vscode-ext` is the VS Code platform adapter (NOT published to npm). Plugins come from the external `salesforce-metadata-plugins` repo. Consumers depend on us; we never depend on them.

## The exported surface, per package (go straight here)

| Package (npm)                                      | Surface source (edit here)                          | Subpaths                                                                                                                                             | READMEs (the written promise)                                 | Published?               |
| -------------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------ |
| `@salesforce/metadata-core-sdk`                    | `packages/core-sdk/src/index.ts`                    | `./design-system`, `./vibe-edit`, `./components`, `./components/*`, `./constants`, `./test-helpers` (see `packages/core-sdk/package.json` `exports`) | `packages/core-sdk/README.md`, root `README.md`               | yes                      |
| `@salesforce/metadata-visualizer-core` (framework) | `packages/framework/src/index.ts`                   | `./abstractions` (see `packages/framework/package.json` `exports`)                                                                                   | `packages/framework/README.md`, root `README.md`              | yes                      |
| `@salesforce/metadata-visualizer-web`              | `packages/visualizer-web-adapter/src/index.ts`      | —                                                                                                                                                    | `packages/visualizer-web-adapter/README.md`, root `README.md` | yes                      |
| `salesforcedx-metadata-visualizer-vscode`          | not exported — AFV consumes via command ids (below) | —                                                                                                                                                    | —                                                             | **no** (no npm baseline) |

## Where the seam symbols are defined (watch-list → file)

The watch-list in SKILL.md names the load-bearing symbols. This is where each lives — jump directly:

- **postMessage envelope** — `PluginDataResponse`, `PluginDataContext`: `packages/core-sdk/src/sdk/webviewMessageTypes.ts`. `WebviewMessageType`, `VALID_MESSAGE_TYPES`: same file + `packages/core-sdk/src/sdk/constants.ts`.
- **Host-comms utils** — `getPluginData`, `sendToHost`, `onDataUpdate`: `packages/core-sdk/src/sdk/utils/HostCommunicationUtils.ts`.
- **Plugin contracts** — `IVisualizationPlugin`: `packages/core-sdk/src/sdk/contracts/core/IVisualizationPlugin.ts`; `IMetadataParser`: `.../contracts/core/IMetadataParser.ts`; `MetadataPluginInfo` + other payload types: `packages/core-sdk/src/sdk/contracts/types/`.
- **Platform abstractions** — `IPlatformContext`: `packages/core-sdk/src/sdk/abstractions/core/IPlatformContext.ts`; `IFileSystem`/`ILogger`/`ITelemetry`: `packages/core-sdk/src/sdk/abstractions/services/`.
- **Framework core** — `PluginManager`: `packages/framework/src/core/PluginManager.ts`; `VisualizationEngine` (+ `invocationId` threading on `visualize`): `packages/framework/src/core/VisualizationEngine.ts`; `HtmlVizGenerator`: `.../core/HtmlVizGenerator.ts`; `ErrorManager`: `.../core/ErrorManager.ts`; result/registered types: `.../core/types.ts`.
- **Web adapter** — the five `WebVisualizationEngine` methods: `packages/visualizer-web-adapter/src/WebVisualizationEngine.ts`; `createWebVisualizationEngine`: `.../src/createWebVisualizationEngine.ts`; `HttpAsset`/`PluginInfo`/`VisualizeOutcome`/`WebAdapterOptions`/`PluginDataUpdateMessage<T>`: `packages/visualizer-web-adapter/src/types/`.
- **AFV / VS Code seam (untyped, no npm baseline)** — command ids registered in `packages/visualizer-vscode-ext/src/activation/registerCommands.ts`. Consumed: `sf.metadata.viz.getVisualizerInfo` (returns `Promise<unknown>`; AFV checks truthiness only) and `sf.metadata.viz.showVisualizer` (single string arg). Contribution declared in `packages/visualizer-vscode-ext/package.json` `contributes.commands`.

## How each seam consumes us (so you don't re-derive it)

- **Codey / App Studio — typed seam.** Hosts our HTML bundle in a sandboxed iframe, talks over `postMessage` with the `PluginDataResponse` envelope. Both sides TypeScript; Codey re-declares `PluginDataResponse`. Goes through web-adapter → framework, so framework breaks propagate. Breaks = **shape** breaks in exported types + the bundle round-trip.
- **Agentforce Vibes (AFV) — untyped seam.** VS Code extension calling `executeCommand("sf.metadata.viz.getVisualizerInfo", filePath)` → `Promise<unknown>`, reads **no fields**, only `if (vizInfo)`. Breaks = **command identity / contribution / truthiness**, NOT field renames. Only in scope when `packages/visualizer-vscode-ext` changes.

## Baseline & build (Step 3 / Step 6 quick reference)

- Baseline = last **published** npm release only, fetched in a temp dir outside the repo from `https://registry.npmjs.org/`: `npm view "$PKG" version`, then `npm pack "$PKG@<semver>" --ignore-scripts`, extract, read `package/dist/*.d.ts`. Never pack local code, a path, or a git/GitHub source (even merged to `main`). No published semver version → SKIP that package (`continue`, don't pack).
- Head surface = source at `HEAD`: the `src/index.ts` entries above + `package.json` `exports`. Never build; don't trust local `dist/`.
- In-repo consumer check (when core-sdk/framework changed): static only — `rg` the changed symbols in `packages/visualizer-vscode-ext/src` and `packages/visualizer-web-adapter/src`, read each call site against the new signature. No `npm run typecheck`.

## Maintenance

When a new cross-boundary symbol or subpath export is added, add its file location here in the same PR. This map is only as fast as it is current.
