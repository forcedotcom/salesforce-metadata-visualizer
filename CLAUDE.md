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
- **ErrorManager** (framework) — Central error state: stores current error, emits to listeners
- **ErrorBoundary** — React error boundary component (moved to plugins repo at `src/shared/components/ErrorBoundary.tsx`)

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

### Key Features

- **Single-request bundles** — `getSelfContainedPluginHtml()` returns fully self-contained HTML with all assets (JS, CSS, platform styles) inlined. Perfect for iframe embedding.
- **Asset minification** — HTML, inline JS, and CSS are automatically minified during bundle generation using html-minifier-terser, reducing payload size.
- **HTTP compression ready** — Host can optionally add HTTP compression middleware (e.g., Express `compression`) for ~72-75% size reduction with Brotli (300KB → ~75KB).
- **Asset inlining** — All external references (`<script src>`, `<link href>`, `@dist/`) are inlined into the HTML, eliminating additional HTTP requests. Typical bundle: ~300KB minified.
- **CompositeFileSystem** — Routes user project files through host's `IFileSystem`, plugin assets through adapter's bundled `dist/`.
- **Interface inversion** — Host implements one interface (`IFileSystem`), gets back `HttpAsset` payloads to serve.
- **Zero framework coupling** — Returns plain data structures; host controls HTTP layer.

### Integration Pattern

```typescript
// Host implements IFileSystem (delegates to existing project service)
const fileSystem = new AppStudioFileSystem(projectDir);
const engine = await createWebVisualizationEngine({ fileSystem });

// Route 1: List plugins
app.get('/visualizer/plugins', (req, res) => {
  res.json(engine.listPlugins());
});

// Route 2: Serve plugin bundle (one request, zero dependencies)
app.get('/visualizer/:pluginId', async (req, res) => {
  const bundle = await engine.getSelfContainedPluginHtml(req.params.pluginId);
  res.type(bundle.contentType).send(bundle.body); // ~300KB minified
});

// Optional: Add compression middleware for automatic Brotli/gzip compression
import compression from 'compression';
app.use(compression()); // Reduces bundle to ~75KB (72-75% size reduction)

// Route 3: Parse metadata (called by plugin via postMessage)
app.post('/visualizer/parse', async (req, res) => {
  const outcome = await engine.visualizeFile(req.body.filePath);
  res.json(outcome.result);
});
```

**Reverse Proxy Support:** For separate-assets mode (not bundled), the adapter defaults to relative URLs that work behind reverse proxies. Call `engine.getPluginIndexHtml(pluginId)` without options to use proxy-safe defaults. Override only if your routing differs from the standard pattern. See [`packages/visualizer-web-adapter/README.md`](packages/visualizer-web-adapter/README.md#reverse-proxy--path-prefix-support) for details.

### Bundle Generation Flow

`getSelfContainedPluginHtml()` creates a single HTML file with zero external dependencies:

1. **Read plugin HTML** — Loads the plugin's `index.html` template
2. **Read platform CSS** — Loads the framework's design system CSS
3. **Inline assets** (`assetInliner.ts`) — Transforms all external references:
   - `<link href="@dist/platform.css">` → `<style>/* platform CSS */</style>`
   - `<script src="./assets/index.js">` → `<script>/* plugin JS */</script>`
   - `<link href="./assets/index.css">` → `<style>/* plugin CSS */</style>`
4. **Inject host bridge** — Adds bootstrap script for host-plugin communication
5. **Minify HTML** — Uses html-minifier-terser to remove whitespace, comments, and minify inline JS/CSS

**Result:** Single minified HTML file (~300KB) ready for iframe embedding with zero additional HTTP requests. Host can optionally add HTTP compression middleware (e.g., Express `compression`) for ~72-75% reduction (~75KB with Brotli).

### Performance & Caching

**Bundle approach characteristics:**

- **Without compression:** ~300KB minified HTML, single HTTP request
- **With host compression middleware:** ~75KB download (Brotli), ~72-75% size reduction, ~150ms on 4G
- **Cache strategy:** Host can implement ETag-based caching for efficient revalidation

**Trade-offs vs. separate assets:**

- **Pros:** Zero path resolution issues, single request (eliminates waterfall), simple integration, fast first paint
- **Cons:** No cross-plugin asset caching (platform CSS downloaded per plugin), larger initial payload vs. separate assets

**When to use bundled approach:**

- Behind reverse proxies (avoids path resolution complexity)
- Low-moderate frequency usage
- Single-plugin workflows dominate
- Simplicity and reliability are priorities
- POC/prototype phases

See [`packages/visualizer-web-adapter/BUNDLE-VS-SEPARATE-ASSETS.md`](packages/visualizer-web-adapter/BUNDLE-VS-SEPARATE-ASSETS.md) for detailed caching analysis and separate assets integration pattern.

See [`packages/visualizer-web-adapter/README.md`](packages/visualizer-web-adapter/README.md) and [`INTEGRATION-EXAMPLE.md`](packages/visualizer-web-adapter/INTEGRATION-EXAMPLE.md) for complete docs.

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
