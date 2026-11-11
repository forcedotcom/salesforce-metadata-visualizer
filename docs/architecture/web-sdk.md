---
sidebar_position: 6
title: Web SDK
---

# Web SDK (`@salesforce/metadata-visualizer-web`)

The web adapter lets the framework run in **any HTTP environment** — App Studio,
a custom web service, anything that isn't VS Code. A host implements **one
interface** (`IFileSystem`) and gets back plain data structures to serve; the SDK
never touches the transport layer.

Package: `@salesforce/metadata-visualizer-web` (`packages/visualizer-web-adapter`),
ESM, `engines.node >= 22`.

## Construction

There is exactly one public construction path — the factory, which guarantees
plugins finish loading before you get an engine:

```typescript
import { createWebVisualizationEngine } from '@salesforce/metadata-visualizer-web';

const engine = await createWebVisualizationEngine({
  fileSystem, // REQUIRED — your IFileSystem implementation
  telemetry, // optional — defaults to a no-op
});
```

`WebAdapterOptions` has only those two fields; `fileSystem` is required. There's
no logger option (an internal no-op logger is always used). Internally the
factory wraps your file system in a `CompositeFileSystem` that intercepts only
`readFile`/`exists` for paths under the SDK's own bundled `dist/` (to read plugin
assets) and forwards everything else to your host FS.

## The API

The engine exposes a small, error-first surface. The core flow is **two-step**:
`visualizeMetadata` produces a static UI shell (no parsing); the loaded iframe
then requests parsed data separately, served from `getParsedMetadata`.

### `getPlugin(metadataFile): PluginInfo | null`

Resolves a file path to its plugin by matching registered file patterns.
Synchronous and side-effect-free. Returns `{ id, displayName, filePatterns, priority? }`
or `null`.

### `visualizeMetadata(pluginId, options?): { bundle, error }`

Generates the plugin UI shell as **fully self-contained HTML** — all JS, CSS, and
platform CSS inlined, plus the host bridge injected. **No metadata parsing
happens here.** Perfect for `<iframe srcdoc="...">`.

- `options.theme?` — an optional design-system theme; validated against the known
  themes.
- Returns `{ bundle: HttpAsset<string> | null, error: PluginError | null }`. The
  bundle has `contentType: 'text/html; charset=utf-8'` and
  `cacheControl: 'public, max-age=86400'`.
- Error categories produced: `Validation` (empty `pluginId` or invalid theme),
  `Configuration` (unknown `pluginId`), `Runtime` (asset read/inline failure).

### `getParsedMetadata(metadataFilePath): VisualizeOutcome`

Parses metadata and returns `{ result, error }` — no HTML. This is what the
loaded iframe's `REQUEST_PLUGIN_DATA` is served from. Empty path → a `Validation`
error.

### `getUpdatedParsedMetadata(metadataFilePath): { error, pluginDataUpdateMessage }`

Produces a ready-to-post `PLUGIN_DATA_UPDATE` message for an already-loaded
iframe — the basis for live updates via file watchers. The message uses a
per-file monotonic counter for its `fileId` (`` `${filePath}@${seq}` ``), so
concurrent updates never collide.

### `dispose()`

Idempotent. Clears internal state and calls `framework.dispose()` (which disposes
the owned `ErrorManager`). The engine **owns** its framework — don't share one
framework across engines and dispose here.

## Bundle generation & asset inlining

`visualizeMetadata` builds a single HTML file with zero external dependencies:

```mermaid
flowchart TD
  A["visualizeMetadata(pluginId)"] --> B["look up plugin"]
  B --> C["read plugin index.html + assets + design-system CSS<br/>(BundledPluginAssetReader, from SDK dist/)"]
  C --> D["inlineAssets()"]
  D --> D1["inline platform CSS<br/>(@dist link → style)"]
  D --> D2["inline scripts<br/>(relative src → inline script)"]
  D --> D3["inline stylesheets<br/>(relative href → style)"]
  D --> E["injectBootstrap()<br/>host↔plugin bridge"]
  E --> F["self-contained HTML (HttpAsset)"]
```

Only **relative** asset references are inlined; absolute/rooted URLs
(`http(s):`, `//`, `data:`, `blob:`, `/`) are left alone. A build-time step
(`scripts/copy-plugin-assets.mjs`) copies each plugin's compiled `ui/` tree and
the design-system CSS into the SDK's `dist/` — which is why the plugins repo must
be built before the web adapter (see [Environment Setup](../getting-started/setup.md)).

## Per-request error isolation

`getParsedMetadata` uses the framework's [per-invocation isolation](error-handling.md):
it mints a `crypto.randomUUID()`, registers a **filtered** error listener for that
ID, calls `framework.visualize(path, invocationId)`, and returns
`{ result, error: result ? null : captured }`, always unsubscribing in `finally`.
Concurrent requests sharing one `ErrorManager` never cross-contaminate.

## HTTP integration pattern

The SDK returns plain data; you own the HTTP layer. The canonical Express-style
shape (resolve file → plugin → bundle; parse on demand; push live updates) is
documented in the repo's root
[`CLAUDE.md`](https://github.com/forcedotcom/salesforce-metadata-visualizer/blob/main/CLAUDE.md)
under "Web SDK → Integration Pattern". There is **no** status-code helper in the
SDK — map `error.category` to HTTP codes in your host (the SDK's JSDoc suggests
`Validation → 400`, `Configuration → 404`, else `500`).

Back to **[Architecture Overview](overview.md)**.
