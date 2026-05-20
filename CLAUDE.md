# Salesforce Metadata Visualizer

## Overview

Monorepo providing a VS Code extension for visualizing Salesforce metadata files (flexipages, schema/objects) as interactive diagrams. Plugins are provided by the external `salesforce-metadata-plugins` repo.

## Monorepo Structure

```
packages/
  core-sdk/              # Shared contracts, types, utilities (no framework/vscode deps)
  framework/             # Plugin lifecycle management, visualization engine (platform-agnostic)
  visualizer-vscode-ext/ # VS Code extension (platform adapter)
  visualizer-web-adapter/# Browser/HTTP platform adapter (for AppStudio, web hosts)
```

**Dependency direction:** core-sdk <- framework <- vscode-ext / web-adapter. Architecture tests enforce no cross-package violations.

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

## Visualization Modes

Two rendering modes controlled by `VisualizationModeResolver` (default: Pro Code):

- **ProCodeVisualizerMode** (active) — Opens metadata as text editor with visualization in a side panel
- **EasyVisualizerMode** (exists but not currently used) — Opens metadata file directly as visualization in a custom editor panel

Mode is read from `salesforce.metadataVisualizer.mode` setting, defaulting to `PRO_CODE`. Factory: `VisualizerModeFactory` in `visualizer-vscode-ext/src/visualization/modes/factory/`.

## Webview Architecture

`WebviewHost` (`visualizer-vscode-ext/src/visualization/webview/`) manages the VS Code webview panel:

- Singleton pattern per visualization
- Template system: `LoadingTemplate`, `ErrorTemplate`, `UnsavedChangesTemplate`, `UnsupportedTemplate`, `HeaderBarTemplate`
- Plugin React UIs loaded via `reactBuildsBasePath` from `IPlatformContext`

### Host-Plugin Communication

Message passing replaces global scope data injection for security and flexibility:

- **Bootstrap**: `vscodeHostApiBootstrap` injects `window.__ExtensionHostPostMessage` (VS Code bridge) before plugin code loads
- **Plugin requests data**: Plugins call `getPluginData()` from `@salesforce/metadata-core-sdk/utils/HostCommunicationUtils`, which sends `REQUEST_PLUGIN_DATA` message
- **Host responds**: `VSCodeVisualizationEngine` receives message, responds with `PLUGIN_DATA_RESPONSE` containing parsed metadata, context, and file ID
- **Error reporting**: Plugins send errors via `sendToHost()` with `PLUGIN_ERROR` message type

**Message types** (`WebviewMessageType` from core-sdk):

- `REQUEST_PLUGIN_DATA` — Plugin requests data from host
- `PLUGIN_DATA_RESPONSE` — Host sends data to plugin
- `PLUGIN_ERROR` — Plugin reports error to host
- `RETRY_VISUALIZATION` — User requests re-visualization after error

**Utilities** (`HostCommunicationUtils.ts` in core-sdk):

- `sendToHost(message: WebviewMessage): boolean` — Send message to host (tries `__ExtensionHostPostMessage`, falls back to `window.parent.postMessage`)
- `getPluginData(timeoutMs?: number): Promise<PluginDataResponse | null>` — Request plugin data with single-flight guard (max one in-flight request)

## Error Handling

- **ErrorBuilder** (core-sdk) — Fluent builder for `PluginError` with `.category()`, `.message()`, `.build()`. Categories: USER, SYSTEM, NETWORK, PLUGIN
- **ErrorManager** (framework) — Pure event bus: dispatches `PluginError` to subscribed listeners. Does not store errors. Multi-subscriber.
- **ErrorBoundary** — React error boundary component (moved to plugins repo at `src/shared/components/ErrorBoundary.tsx`)

### ErrorManager API

```typescript
errorManager.reportError(error, invocationId?)         // dispatch to matching listeners
errorManager.onErrorReported(callback, options?)       // subscribe; returns unsubscribe fn
errorManager.dispose()                                 // remove all listeners
```

`onErrorReported` accepts an optional `{ invocationId }` filter. Filtered listeners only fire for `reportError` calls with the same `invocationId`. Unfiltered listeners (no `options`) receive every error.

### Per-invocation error isolation

`VisualizationEngine.visualize(filePath, invocationId?)` accepts an optional `invocationId` and threads it through every internal `reportError` call. This enables platform adapters with concurrent callers (web adapter HTTP requests) to register a filtered listener and capture only their own errors.

- **VS Code** — single-tenant, calls `visualize(filePath)` without an ID, registers an unfiltered listener at startup. Receives every error.
- **Web adapter** — generates `randomUUID()` per `getParsedMetadata()` call, registers a filtered listener, passes the ID into `visualize()`. Concurrent requests are fully isolated; errors never bleed across requests.

The framework owns its `ErrorManager` instance — `framework.dispose()` disposes it. Platform adapters should not call `getErrorManager().dispose()` directly.

## Feature Flag System

Plugins can be disabled via two VS Code settings tiers:

**User-facing toggles** (`enabledPlugins` — uses display names):

```json
"salesforce.metadataVisualizer.enabledPlugins": {
  "Flexipages": false,
  "Data Model": false
}
```

**Advanced settings** (`advanced` — plugin-specific development flags):

```json
"salesforce.metadataVisualizer.advanced": {
  "flexipage.enableDebugLogging": true
}
```

Pattern: `<pluginId>.<flagName>`. Plugin teams use this to expose custom flags for development purposes. These are not for enabling/disabling plugins — use `enabledPlugins` for that. Both tiers merge into `pluginSettings` passed to `getAllVisualizers()`, with `enabledPlugins` taking precedence. All plugins are enabled by default (opt-out pattern).

## Configuration

- `VisualizerConfigStore` reads from `salesforce.metadataVisualizer.*` VS Code settings
- `autoLoadVisualization` — auto-open visualization when switching files
- `advanced` — object with plugin feature flags and other advanced settings

## Plugins Repo

External repo (`salesforce-metadata-plugins`) published as `@salesforce/metadata-plugins` on npm. Exports `getAllVisualizers()` which returns `IVisualizationPlugin[]`. CI workflows install plugins from the npm registry — no cross-repo checkout needed for build/test.

## Web Adapter (`visualizer-web-adapter`)

Browser/HTTP platform adapter for non-VS Code hosts (AppStudio, custom web services). Enables the framework to run in any HTTP environment with a single required interface: `IFileSystem`.

### Core API

The `WebVisualizationEngine` class exposes three primary methods:

1. **`visualizeMetadata(filePath)`** — Returns `{ bundle: HttpAsset | null, error: PluginError | null }`
   - Generates fully self-contained HTML with all assets (JS, CSS, platform styles) inlined
   - Zero additional HTTP requests needed
   - Perfect for iframe embedding: `<iframe srcdoc="..."></iframe>`
   - Use for single-request "show this file" endpoints

2. **`getParsedMetadata(filePath)`** — Returns `VisualizeOutcome` with `{ result, error }`
   - Parses metadata and returns structured data without HTML generation
   - Plugins request this via postMessage
   - Use for data analysis, validation, REST endpoints

3. **`getUpdatedParsedMetadata(filePath)`** — Returns `{ error, pluginDataUpdateMessage }`
   - Generates update message for posting to existing plugin iframe
   - Use with file watchers for live updates without full page reload
   - Plugins listen via `onDataUpdate` from `HostCommunicationUtils`

4. **`dispose()`** — Releases all resources (idempotent, call on shutdown)

### Integration Pattern

```typescript
// Host implements IFileSystem (delegates to existing project service)
const fileSystem = new AppStudioFileSystem(projectDir);
const engine = await createWebVisualizationEngine({ fileSystem });

// Route 1: Generate HTML bundle (single request)
app.post('/visualizer/bundle', async (req, res) => {
  const { bundle, error } = await engine.visualizeMetadata(req.body.filePath);
  if (error) {
    return res
      .status(error.category === 'Configuration' ? 415 : 500)
      .json({ error: error.message });
  }
  res.type(bundle.contentType).send(bundle.body);
});

// Route 2: Parse metadata only
app.post('/visualizer/parse', async (req, res) => {
  const outcome = await engine.getParsedMetadata(req.body.filePath);
  if (outcome.error) {
    return res.status(500).json({ error: outcome.error.message });
  }
  res.json({ data: outcome.result.data });
});

// Route 3: Live updates (file watcher integration)
fileWatcher.on('change', async (filePath) => {
  const { pluginDataUpdateMessage } = await engine.getUpdatedParsedMetadata(filePath);
  if (pluginDataUpdateMessage) {
    wss.clients.forEach((client) => client.send(JSON.stringify(pluginDataUpdateMessage)));
  }
});

// Optional: Add compression middleware for Brotli/gzip (60-80% size reduction)
import compression from 'compression';
app.use(compression());
```

### Key Features

- **Single-request bundles** — `visualizeMetadata()` returns fully self-contained HTML with all assets inlined
- **HTTP compression ready** — Host can add compression middleware (e.g., Express `compression`) for significant size reduction
- **Asset inlining** — All external references (`<script src>`, `<link href>`, `@dist/`) inlined into HTML
- **Live updates** — `getUpdatedParsedMetadata()` enables push updates to loaded iframes without reload
- **Error-first design** — All methods return structured `PluginError` with category, message, context, stackTrace
- **Concurrent-safe** — All methods handle per-request error isolation internally
- **Interface inversion** — Host implements one interface (`IFileSystem`), gets back `HttpAsset` payloads to serve
- **Zero framework coupling** — Returns plain data structures; host controls HTTP layer

### Bundle Generation Flow

`visualizeMetadata()` creates a single HTML file with zero external dependencies:

1. **Find plugin** — Matches file to registered plugin by file pattern
2. **Parse metadata** — Calls plugin parser to extract structured data
3. **Read assets** — Loads plugin HTML, JS, CSS, and platform CSS
4. **Inline assets** (`assetInliner.ts`) — Transforms all external references:
   - `<link href="@dist/platform.css">` → `<style>/* platform CSS */</style>`
   - `<script src="./assets/index.js">` → `<script>/* plugin JS */</script>`
   - `<link href="./assets/index.css">` → `<style>/* plugin CSS */</style>`
5. **Inject host bridge** — Adds bootstrap script for host-plugin postMessage communication

**Result:** Single HTML file ready for iframe embedding with zero additional HTTP requests. Host can optionally add HTTP compression middleware (e.g., Express `compression`) for significant size reduction with Brotli.

### Error Handling

All methods use error-first return pattern (no exceptions thrown):

```typescript
const { bundle, error } = await engine.visualizeMetadata(filePath);
if (error) {
  logger.error('Visualization failed', {
    category: error.category, // Configuration | Runtime | Parsing | etc.
    message: error.message, // Human-readable error
    context: error.context, // Additional error context
    stackTrace: error.stackTrace, // Full stack for debugging
  });
}
```

**Error categories** map to HTTP status codes: `Configuration` → 400/415, `Runtime` → 500, `Parsing` → 422, etc.

## Build & Test

```bash
# Root workspace commands (preferred)
npm run build          # Build all packages (respects dependency order)
npm test               # Run all tests (Jest, multi-project)
npm run lint           # ESLint across all packages
npm run typecheck      # TypeScript type checking across all packages
npm run verify         # Full CI check: lint + typecheck + build + test + automation-test
npm run dev            # Watch mode for all packages

# Per-package builds
npm run build:core-sdk
npm run build:framework
npm run build:visualizer

# Per-package tests
npm run test:core-sdk
npm run test:framework
npm run test:visualizer

# E2E tests
npm run automation-test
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

- **Phase A:** GitHub Releases only.
- **Phase B:** npm publishing enabled (`NPM_PUBLISHING_ENABLED=true`). VS Code Marketplace + OpenVSX publishing active.
- **Phase C:** CTC integration for marketplace publishing (when required).
- **Phase D (Now):** All `file:` deps removed. All packages reference npm registry versions.

### Release Scripts

- `scripts/prepare-release.js` — Bump version, update downstream dependency references, generate changelog.
- `scripts/detect-changes.js` — Detect which packages changed since last release tag (future improvement)

### Key Workflows

- `prepareRelease.yml` — Creates release branch from `main` with version bump + CHANGELOG
- `releasePackage.yml` — Full pipeline: validate, build, test, tag, GitHub Release (changelog only), publish to VS Code Marketplace + OpenVSX (vscode-ext), npm publish (when enabled), notify downstream
- `publishVSCode.yml` — Reusable workflow to publish VSIX to VS Code Marketplace (called inline by releasePackage or manually via workflow_dispatch)
- `publishOpenVSX.yml` — Reusable workflow to publish VSIX to OpenVSX (called inline by releasePackage or manually via workflow_dispatch)
- `onPluginsRelease.yml` — Receives `repository_dispatch` from plugins, creates PRs (Phase A — active)
- `generateChangelog.yml`, `tagAndRelease.yml` — Reusable sub-workflows

### Cross-Repo Coordination

- When `core-sdk` is released, `releasePackage.yml` can send `repository_dispatch` to plugins repo to auto-create a PR updating peerDependency version (currently disabled)
- When plugins is released, `onPluginsRelease.yml` receives dispatch and creates PRs for viz-core (if major) and vscode-ext (always) (currently disabled)
- All packages are on npm — coordination updates version ranges in package.json, not file paths
- Uses `IDEE_GH_TOKEN` for `repository_dispatch` (already has `repo` scope)
