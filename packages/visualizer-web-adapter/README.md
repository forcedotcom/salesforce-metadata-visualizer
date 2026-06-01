# @salesforce/metadata-visualizer-web-adapter

Browser-host platform adapter for the [Salesforce Metadata Visualizer framework](../framework). Lets any HTTP-style host (AppStudio, custom services, demo pages) plug a host-supplied filesystem into the framework and serve plugin visualizations to a browser.

This package mirrors the role `visualizer-vscode-ext` plays for VS Code: it owns the host-specific plumbing (postMessage bootstrap, plugin asset bundling, `@dist/` URL rewriting) and exposes a small façade so consumers never see plugin internals.

## Interfaces the host must implement

The adapter is built around the principle of _interface inversion_: we define small contracts in `core-sdk`, and each host (AppStudio, VS Code, others) implements them. The adapter does not impose a transport, a router, or a filesystem layout — it just consumes what the host supplies and returns blobs the host can serve.

There is **exactly one** interface AppStudio must implement. Everything else has a sensible default and only needs custom implementation if the host has unusual requirements.

### Required: `IFileSystem` (from `@salesforce/metadata-core-sdk`)

This is the only interface the host _must_ implement. It is the host's bridge between the framework and the user-project files the host owns.

#### Why this is required

Plugin parsers (`SchemaParser`, `FlexipageParser`, future plugins) read the user's metadata files through this interface. The host implements it once against its existing I/O layer. For AppStudio, this means delegating to `sfdx-project-service`'s `domain/files.ts` — which already knows how to enforce path traversal guards, restricted-path rules (`.git`, `.sf`, `node_modules`, dotfiles), `MAX_PATH_LENGTH`, and per-project isolation.

#### Methods to implement

| Method                                                                                                               | What it does                                                    | Notes for AppStudio                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `readFile(path)`                                                                                                     | Read a file as a UTF-8 string. Returns `Result<string>`.        | Delegate to `domain/files.ts:readFile`. Wrap thrown `RestrictedPathError`/`PathTraversalError` into `{ success: false, error }`.          |
| `writeFile(path, content)`                                                                                           | Write a file. Returns `Result<void>`.                           | Plugins do not write today; you can throw or stub.                                                                                        |
| `exists(path)`                                                                                                       | Whether a file or directory exists. Returns `Promise<boolean>`. | Delegate via `resolveProjectPath` + `fs.stat`.                                                                                            |
| `getMetadata(path)`                                                                                                  | Returns `{ path, fileName, extension }`.                        | Pure path operations + `stat` for existence.                                                                                              |
| `readDirectory(path)`                                                                                                | Lists directory entries with `{ name, isFile }`.                | Delegate to your tree builder.                                                                                                            |
| `findFiles(pattern, maxResults?)`                                                                                    | Workspace-wide glob (e.g. `**/*.object-meta.xml`).              | Pattern language is minimatch with POSIX separators, anchored at the workspace root. Schema plugin uses this to discover related objects. |
| `getWorkspaceRoot()`                                                                                                 | Absolute path of the project root.                              | One project per `IFileSystem` instance — construct one per request bound to that request's project.                                       |
| `normalizePath`, `separator`, `basename`, `dirname`, `join`, `extname`, `parse`, `relative`, `resolve`, `isAbsolute` | Pure string operations.                                         | Just delegate to Node's `path` module.                                                                                                    |

The full type definition lives at `@salesforce/metadata-core-sdk` → `IFileSystem`.

### Optional: `IHostBridge`

Defines the small `<script>` tag the adapter injects into every plugin `index.html` before plugin scripts run. The injected script must define `window.__ExtensionHostPostMessage(msg)` per the core-sdk `HostCommunicationUtils` contract — that's the global plugins call to send messages back to the host.

The adapter ships **`BrowserIframeHostBridge`** as the default. It defines `__ExtensionHostPostMessage` to forward to `window.parent.postMessage(msg, '*')`, which is exactly what AppStudio needs when the visualization is rendered inside an iframe in the browser.

| Method                 | What it returns                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| `getBootstrapScript()` | A `<script>` tag (with surrounding `<script>` markup) that defines `window.__ExtensionHostPostMessage`. |

**AppStudio implements nothing here** — they get the default bridge for free. Hosts only override this for non-iframe embeddings (web component, Electron, Salesforce LWR, etc.).

### Optional: `IPluginAssetReader` (from `@salesforce/metadata-core-sdk`)

Defines how plugin React builds and the platform CSS are read. The adapter ships **`BundledPluginAssetReader`** as the default — it reads from the adapter's own bundled `dist/plugins/` directory (populated at build time via `scripts/copy-plugin-assets.mjs`).

| Method                                    | What it returns                                                                                                        |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `readPluginIndexHtml(pluginId)`           | The plugin's `index.html` content.                                                                                     |
| `readPluginAsset(pluginId, relativePath)` | Bytes of an asset (JS, CSS, font, etc.). The relative path comes from the plugin's HTML; the host never normalizes it. |
| `readDesignSystemCss()`                   | The platform CSS bytes.                                                                                                |

**AppStudio implements nothing here** — they get the default reader for free. Hosts only override this if they need a different storage strategy (e.g. a future browser-only consumer that fetches assets via HTTP, or a CDN-backed reader).

### Optional: `ILogger` and `ITelemetry` (from `@salesforce/metadata-core-sdk`)

Standard platform observability hooks. If AppStudio doesn't supply them, the adapter falls back to no-op implementations.

---

## What AppStudio gets back from the adapter

After implementing `IFileSystem` and constructing the engine via `createWebVisualizationEngine`, the host calls these methods. The `WebVisualizationEngine` class provides three core methods:

### Core API Methods

| Method                                       | Returns                                                             | Use Case                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `getPlugin(metadataFilePath)`                | `PluginInfo \| null`                                                | Resolve a metadata file path to its registered plugin (returns `id`, `name`, etc.)    |
| `visualizeMetadata(pluginId)`                | `{ bundle: HttpAsset<string> \| null, error: PluginError \| null }` | Generate a fully self-contained HTML shell for the plugin's UI (no parsing — UI only) |
| `getParsedMetadata(metadataFilePath)`        | `VisualizeOutcome` — `{ result, error }`                            | Parse metadata and return structured data without generating HTML                     |
| `getUpdatedParsedMetadata(metadataFilePath)` | `{ error, pluginDataUpdateMessage }`                                | Generate update message for posting to existing plugin iframe (live updates)          |
| `dispose()`                                  | `void`                                                              | Release all resources (call on shutdown)                                              |

### Method Details

**Two-step flow.** UI generation and metadata parsing are separate calls. `visualizeMetadata` produces the static plugin UI shell (no file I/O, no parsing); the loaded iframe then requests parsed data via `postMessage`, which the host serves from `getParsedMetadata`. Use `getPlugin(filePath)` to resolve a metadata file to its plugin ID before calling `visualizeMetadata`.

**`getPlugin(metadataFilePath)`** — Resolve plugin for a file:

- Matches the file path against registered plugin file patterns
- Returns `PluginInfo` (with `id`) on match, `null` otherwise
- Synchronous and side-effect-free

**`visualizeMetadata(pluginId)`** — Generate UI shell:

- Returns fully self-contained HTML with all assets (JS, CSS, platform styles) inlined
- **No metadata parsing occurs** — this generates the static plugin UI only
- Zero additional HTTP requests needed
- Perfect for iframe embedding: `<iframe srcdoc="..."></iframe>`
- The loaded plugin iframe requests its data separately via postMessage
- Error handling: Check `error` field first, then use `bundle`

**`getParsedMetadata(metadataFilePath)`** — Parse metadata only:

- Returns parsed metadata as structured data
- Use for REST endpoints, data analysis, validation, and as the data source for plugin postMessage requests
- No HTML generation overhead

**`getUpdatedParsedMetadata(metadataFilePath)`** — Live updates:

- Parses file and generates `PluginDataUpdateMessage` ready for iframe postMessage
- Use with file watchers to push updates to already-loaded visualizations
- Plugins listen via `onDataUpdate` from `HostCommunicationUtils`

---

## Integration walkthrough — what AppStudio's server does

This section explains, in prose, how AppStudio's server uses the adapter end-to-end. We deliberately keep code minimal here — the actual route plumbing depends on AppStudio's own framework conventions (Fastify under `/v1`, Problem Details errors, etc.). The shape below is what the integration looks like at the seams.

### Step 1 — Implement `IFileSystem`

AppStudio writes a single class — call it `AppStudioFileSystem` — that lives alongside their existing `domain/files.ts`. Each method on the class delegates to AppStudio's existing helpers (`readFile`, `buildTree`, `resolveProjectPath`). The class is constructed per request, bound to that request's project root via `getProjectDir(projectId)`.

```ts
// AppStudio's side — sketch only, actual delegation per AppStudio conventions
class AppStudioFileSystem implements IFileSystem {
  constructor(private readonly projectDir: string) {}
  // readFile, findFiles, exists, getMetadata, readDirectory →
  //     delegate to domain/files.ts
  // pure-string helpers (basename, join, etc.) → delegate to node:path
  // getWorkspaceRoot() → return this.projectDir
}
```

### Step 2 — Construct the engine per request

For each incoming HTTP request that needs visualization, AppStudio:

```ts
const fileSystem = new AppStudioFileSystem(await getProjectDir(projectId));
const engine = await createWebVisualizationEngine({ fileSystem, logger });
// Use the engine, then dispose when the request ends.
```

Per-request construction is fine for a POC because plugin loading is cheap. Production AppStudio can cache engines per project if profiling shows it matters.

### Step 3 — Wire HTTP routes

AppStudio adds visualizer routes to its existing service using the three core `WebVisualizationEngine` methods:

#### Route 1: Generate HTML Bundle

```ts
app.post('/v1/projects/:id/visualizer/bundle', async (req, res) => {
  const { filePath } = req.body;

  // Resolve file → plugin first; visualizeMetadata takes a pluginId, not a path.
  const pluginInfo = engine.getPlugin(filePath);
  if (!pluginInfo) {
    return res.status(415).json({ error: 'No plugin found for this file type' });
  }

  const { bundle, error } = await engine.visualizeMetadata(pluginInfo.id);

  if (error) {
    const status = error.category === 'Configuration' ? 415 : 500;
    return res.status(status).json({
      error: error.message,
      category: error.category,
      context: error.context,
    });
  }

  res.type(bundle.contentType).set('Cache-Control', bundle.cacheControl).send(bundle.body);
});
```

**Use case:** Generate the plugin UI shell for iframe embedding. Returns fully self-contained HTML with all assets inlined. Note: this generates the UI only — the loaded iframe requests parsed metadata separately via postMessage, served by the `/parse` route below.

#### Route 2: Parse Metadata

```ts
app.post('/v1/projects/:id/visualizer/parse', async (req, res) => {
  const { filePath } = req.body;
  const outcome = await engine.getParsedMetadata(filePath);

  if (outcome.error) {
    return res.status(500).json({
      error: outcome.error.message,
      category: outcome.error.category,
    });
  }

  res.json({
    data: outcome.result.data,
    metadata: outcome.result.metadata,
    filePath: outcome.result.filePath,
  });
});
```

**Use case:** Data-only endpoint. Plugins request this via postMessage; useful for validation, analysis, and structured data access.

#### Route 3: Live Updates

```ts
app.post('/v1/projects/:id/visualizer/update', async (req, res) => {
  const { filePath } = req.body;
  const { error, pluginDataUpdateMessage } = await engine.getUpdatedParsedMetadata(filePath);

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  // Return message for host to post to iframe
  res.json({ updateMessage: pluginDataUpdateMessage, success: true });
});

// File watcher integration (server-side)
fileWatcher.on('change', async (filePath) => {
  const { pluginDataUpdateMessage } = await engine.getUpdatedParsedMetadata(filePath);
  if (pluginDataUpdateMessage) {
    // Send to connected clients via WebSocket
    wss.clients.forEach((client) => {
      client.send(JSON.stringify(pluginDataUpdateMessage));
    });
  }
});
```

**Use case:** Push updates to already-loaded iframe when file content changes. Plugins listen via `onDataUpdate`:

```tsx
import { onDataUpdate } from '@salesforce/metadata-core-sdk/utils/HostCommunicationUtils';

useEffect(() => {
  const unsubscribe = onDataUpdate((freshData) => {
    setData(freshData); // Re-render with updated data
  });
  return unsubscribe;
}, []);
```

### Step 4 — Wire the browser side

AppStudio's UI mounts an `<iframe>` whose `src` is the `/ui/:pluginId` URL above. Because the iframe is same-origin (everything served from AppStudio's domain), the bootstrap script the adapter injected can `postMessage` cleanly to the parent window. AppStudio's parent UI listens for those messages and proxies `REQUEST_PLUGIN_DATA` back to its `/visualize` endpoint, then posts `PLUGIN_DATA_RESPONSE` back into the iframe.

This relay logic lives entirely on AppStudio's side. The package gives the iframe a working `__ExtensionHostPostMessage` and an HTML document; AppStudio decides what listens to those messages on the parent.

---

## Architecture rules enforced by tests

The adapter has two strict architectural rules — both checked at test time:

1. **No runtime dependency on `@salesforce/metadata-plugins`.** Plugin React builds are bundled into the adapter's own `dist/plugins/` at build time via `scripts/copy-plugin-assets.mjs` — same pattern the VS Code adapter uses with webpack `CopyPlugin`. The plugins package is referenced only at the workspace root's `devDependencies`. Consumers' `npm install` never pulls plugins in directly.
2. **No `vscode` import.** This is a browser-host adapter; VS Code-flavored code stays in `visualizer-vscode-ext`.

Both are enforced by `src/__tests__/architecture.test.ts`.

See the [Visualizer Web Adapter Decision Doc](../../../Visualizer-Web-Adapter-Decision-Doc.md) for the architectural rationale.

---

## Development

```bash
npm run build       # tsc + scripts/copy-plugin-assets.mjs (populates dist/plugins/, dist/design-system/)
npm test            # jest with coverage
npm run typecheck   # tsc --noEmit
npm run lint
```

Build runs from the workspace root — `@salesforce/metadata-plugins` lives in the root's `devDependencies` and the build script resolves it from there. Building the package outside the workspace is not supported.

## Public API summary

### Core Class

- `WebVisualizationEngine` — Main class with five methods:
  - `getPlugin(metadataFilePath)` — Resolve a file path to its registered plugin
  - `visualizeMetadata(pluginId)` — Generate the plugin UI shell (HTML bundle, no parsing)
  - `getParsedMetadata(metadataFilePath)` — Parse metadata only
  - `getUpdatedParsedMetadata(metadataFilePath)` — Generate update message for live updates
  - `dispose()` — Release resources
- `createWebVisualizationEngine(opts)` — Async factory function

### Supporting Types

- `HttpAsset<T>` — Response wrapper: `{ contentType, body, cacheControl }`
- `PluginError` — Structured error: `{ category, message, stackTrace?, context? }`
- `VisualizeOutcome` — Parse result: `{ result, error }`
- `PluginDataUpdateMessage<T = unknown>` — Update message for postMessage: `{ type: 'PLUGIN_DATA_UPDATE', payload: PluginDataResponse<T> }`. Generic `T` lets plugin code with a known data shape opt into type-safety; consumers can narrow on `message.type` in a discriminated-union switch.
- `WebAdapterOptions` — Engine constructor options

### Optional Customization

- `IHostBridge` + `BrowserIframeHostBridge` — postMessage bridge (default: iframe parent window)
- `IPluginAssetReader` + `BundledPluginAssetReader` — Asset loading (default: bundled dist/)

## License

BSD-3-Clause.
