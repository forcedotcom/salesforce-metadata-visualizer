# Salesforce Metadata Visualizer — Project Explanation

> A one-pager to explain what this project is, how it's architected, and why the key decisions were made. Written to be read by a new engineer, a lead, or an interviewer.

---

## 1. What it is (the elevator pitch)

Salesforce metadata (Flexipages, schema/objects, etc.) lives as verbose XML/JSON files that are hard to read. This project turns those files into **interactive visual diagrams** so developers can _see_ the structure instead of parsing markup in their heads.

It ships primarily as a **VS Code extension**, but the same visualization engine is packaged as a **web/HTTP SDK** so it can run inside non-VS Code hosts (e.g. Salesforce's AppStudio, custom web services). The actual "how do I draw a Flexipage" logic lives in a separate **plugins repo** — this repo is the _platform_ that hosts those plugins.

**One-line summary:** a platform-agnostic framework that matches a metadata file to a plugin, parses it, and renders a plugin-owned React UI — deployable both as a VS Code extension and as a headless web SDK.

---

## 2. The core problem being solved

Three problems, really:

1. **Readability** — metadata files are machine-oriented; humans need a diagram.
2. **Extensibility** — Salesforce has _many_ metadata types. Baking every renderer into the core would make it unmaintainable. So rendering is delegated to **external plugins** that can evolve independently.
3. **Portability** — the same capability is needed inside VS Code _and_ in a browser/server. So the engine must have **zero dependency on VS Code or Node's `fs`** at its core.

---

## 3. Architecture at a glance

### Monorepo layout (npm workspaces)

```
packages/
  core-sdk/               # Shared contracts, types, utilities — NO framework/vscode deps
  framework/              # Plugin lifecycle + visualization engine — platform-agnostic
  visualizer-vscode-ext/  # VS Code extension (a platform adapter)
  visualizer-web-adapter/ # Web/HTTP SDK: @salesforce/metadata-visualizer-web
```

### Dependency direction (strictly enforced)

```
core-sdk  <-  framework  <-  visualizer-vscode-ext
                         <-  visualizer-web-adapter
```

Lower layers never import higher ones. **Architecture tests fail the build** if this is violated. This is the single most important structural rule in the codebase.

### The two "adapters" pattern

The framework is a brain with no hands. It knows _how_ to orchestrate visualization but nothing about the outside world. Each **adapter** supplies the platform-specific hands:

| Adapter                  | Host          | Supplies                                                                  |
| ------------------------ | ------------- | ------------------------------------------------------------------------- |
| `visualizer-vscode-ext`  | VS Code       | file system via `workspace.fs`, webview panel, telemetry, settings        |
| `visualizer-web-adapter` | Any HTTP host | file system via a host-implemented `IFileSystem`, returns plain HTML/data |

Both adapters talk to the framework only through the abstractions defined in `core-sdk` (`IPlatformContext`, `IFileSystem`, `ILogger`, `ITelemetry`).

---

## 4. Key abstractions (the contracts in core-sdk)

These interfaces are the "API surface" everything else is built on:

- **`IVisualizationPlugin`** — what a plugin must implement: `getMetadataPluginInfo()`, a `parser`, `canHandle()`, `initialize()`, `dispose()`.
- **`IMetadataParser<T>`** — `parse(content, context)` plus an `extractMetadataInfo()` hook that produces display labels.
- **`IPlatformContext`** — the platform abstraction handed to the framework: `fileSystem`, `logger`, `telemetry`, `reactBuildsBasePath`, optional `pluginSettings`. **This is the seam that keeps the framework portable.**
- **`MetadataPluginInfo`** — plugin identity: `id`, `name`, `filePatterns`, `priority`.

Plugins are loaded at runtime from `@salesforce/metadata-plugins` via its `getAllVisualizers(config)` export. The framework validates, initializes, and registers each one.

---

## 5. How a visualization actually happens (the flow)

**VS Code path (default: "Pro Code" mode):**

1. Extension activates → `initializeFramework()` with the VS Code extension context.
2. Reads settings via `VisualizerConfigStore`, builds a `VisualizerPlatformContext`.
3. `PluginManager.loadPlugins()` calls `getAllVisualizers()` and registers plugins.
4. User opens a metadata file → `VSCodeVisualizationEngine` matches file → plugin (by `filePatterns` + `priority`).
5. Metadata opens as a **text editor**; the visualization renders in a **side panel** (`WebviewHost`).
6. The plugin's React UI loads in the webview and **requests its data over postMessage** — the host responds with parsed metadata.

**Two rendering modes** exist, resolved by `VisualizationModeResolver`:

- **ProCodeVisualizerMode** (active) — text editor + side-panel diagram.
- **EasyVisualizerMode** (exists, not currently used) — file opens directly as a diagram in a custom editor.

---

## 6. Host ↔ Plugin communication (a deliberate security decision)

Rather than injecting metadata into the webview's global scope (insecure, brittle), the host and plugin exchange **postMessage messages**. This was a conscious design choice.

- **Bootstrap:** `vscodeHostApiBootstrap` injects a bridge (`window.__ExtensionHostPostMessage`) _before_ plugin code loads.
- **Plugin asks for data:** calls `getPluginData()` → sends `REQUEST_PLUGIN_DATA`.
- **Host answers:** `PLUGIN_DATA_RESPONSE` carrying `PluginDataResponse<T>` (generic, so plugins can type their data).
- **Live updates:** `PLUGIN_DATA_UPDATE` pushes fresh data to an already-loaded iframe (used by the web SDK's file-watcher flow).
- **Errors:** plugin reports via `PLUGIN_ERROR`.

`onDataUpdate` **drops messages whose source isn't the trusted parent/native bridge** — guarding against forged updates from sibling iframes or popups. Security by validation, not by trust.

---

## 7. The Web SDK (portability, delivered)

`@salesforce/metadata-visualizer-web` lets the framework run in _any_ HTTP environment. The host implements exactly **one interface — `IFileSystem`** — and gets back plain data structures to serve. The `WebVisualizationEngine` exposes:

- **`getPlugin(filePath)`** — resolve a file to its plugin (synchronous, side-effect-free).
- **`visualizeMetadata(pluginId)`** — returns a **fully self-contained HTML shell** with _all_ assets (JS/CSS/platform CSS) inlined via `assetInliner.ts`. Zero extra HTTP requests → ideal for `<iframe srcdoc>`. **No parsing happens here — UI only.**
- **`getParsedMetadata(filePath)`** — parses and returns structured data (the iframe requests this over postMessage).
- **`getUpdatedParsedMetadata(filePath)`** — produces a push-update message for live reload.
- **`dispose()`** — idempotent cleanup.

**Two-step design decision:** UI shell and data are separated. The shell is static and cacheable; data is fetched separately by the mounted iframe. This keeps the bundle pure UI and makes concurrent/live scenarios clean.

---

## 8. Error handling design

Error-first, no thrown exceptions across the public web API. Everything returns `{ result, error }`.

- **`ErrorBuilder`** (core-sdk) — fluent builder for `PluginError` with categories: USER, SYSTEM, NETWORK, PLUGIN (web SDK maps categories → HTTP status).
- **`ErrorManager`** (framework) — a pure **event bus**: dispatches errors to subscribers, stores nothing, supports multiple subscribers.
- **Per-invocation isolation** — `visualize(filePath, invocationId?)` threads an `invocationId` through every `reportError`. VS Code is single-tenant (unfiltered listener, gets everything); the web adapter generates a `randomUUID()` per request and registers a **filtered listener**, so **concurrent HTTP requests never leak each other's errors**. This is the key concession to the web SDK being multi-tenant.

The framework owns its `ErrorManager`; adapters must not dispose it directly.

---

## 9. Configuration & feature flags

Controlled through `salesforce.metadataVisualizer.*` VS Code settings, read by `VisualizerConfigStore`:

- **`enabledPlugins`** — user-facing on/off by display name (opt-out; everything enabled by default).
- **`advanced`** — plugin-specific dev flags, pattern `<pluginId>.<flagName>` (e.g. `flexipage.enableDebugLogging`). **Not for enabling/disabling.**
- **`mode`** — `PRO_CODE` (default) vs easy mode.
- **`autoLoadVisualization`** — auto-open when switching files.

Both tiers merge into `pluginSettings` passed to `getAllVisualizers()`, with `enabledPlugins` taking precedence.

---

## 10. Conventions & guardrails

- **ESM everywhere** — `"type": "module"`; `.js` extensions in TS imports; `import`/`export`, never `require`.
- **Platform-agnostic code (core-sdk, framework) must not import `vscode` or Node `fs`.** Architecture tests enforce it.
- BSD 3-Clause license header on all source files.
- Plugin IDs must match folder names in the plugins repo.

---

## 11. Build, test, release

- **Build/test:** npm workspaces, Jest multi-project (`test:core-sdk`, `test:framework`, `test:visualizer`, `test:web`), ESLint, `tsc`. `npm run verify` = lint + typecheck + build + test + E2E.
- **Release model:** trunk-based on `main`; `release/<package>@<version>` branches; per-package tags (`core-sdk@1.2.3`, etc.).
- **Strict publish order:** `core-sdk → plugins (external) → viz-core → vscode-ext`.
- **Distribution:** VS Code Marketplace + OpenVSX for the extension; npm for the SDKs. Phased rollout (currently Phase D — all `file:` deps removed, everything on npm registry versions).

---

## 12. The design decisions that matter most (interview summary)

| Decision                                                 | Why                                                                                     |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **Plugins live in a separate repo**                      | Renderers evolve independently; the platform stays small and stable.                    |
| **Platform-agnostic core + adapters**                    | One engine runs in both VS Code and the browser; VS Code specifics stay in one package. |
| **Strict dependency direction, test-enforced**           | Prevents architectural rot as the monorepo grows.                                       |
| **postMessage instead of global-scope injection**        | Security (source validation) + flexibility (typed, async, live updates).                |
| **UI shell separated from parsed data (web SDK)**        | Static, cacheable, self-contained bundle; data fetched on demand.                       |
| **Error-first API + per-invocation isolation**           | Safe for multi-tenant HTTP hosts; no cross-request error bleed.                         |
| **`IPlatformContext` / `IFileSystem` as the only seams** | A new host integrates by implementing one or two interfaces — nothing else.             |

---

### TL;DR

A monorepo platform that visualizes Salesforce metadata. A **platform-agnostic framework** matches files to **externally-provided plugins**, parses them, and renders plugin-owned React UIs. It runs as a **VS Code extension** and as a **headless web SDK**, sharing one engine through clean **adapter** boundaries — with strict, test-enforced layering, secure postMessage host↔plugin communication, and an error-first, multi-tenant-safe API.
