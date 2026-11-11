---
sidebar_position: 2
title: Contracts & Interfaces
---

# Contracts & Interfaces

Every plugin implements a small set of contracts defined in `core-sdk`
(`packages/core-sdk/src/sdk/contracts/`). These are the seams that keep the
framework free of any metadata-specific knowledge.

:::info Source of truth
The signatures below are verified against the current `core-sdk` source. If a
signature here ever disagrees with the code, the **code wins** — start from
`packages/core-sdk/src/sdk/contracts/core/`.
:::

## `IVisualizationPlugin<TData>`

The top-level plugin contract. A plugin bundles metadata about itself, a parser,
and lifecycle hooks.

```typescript
interface IVisualizationPlugin<TData = unknown> {
  getMetadataPluginInfo(): MetadataPluginInfo;
  parser: IMetadataParser<TData>;
  canHandle(filePath: string): boolean;
  initialize(context: IPlatformContext): Promise<void>;
  dispose?(): void;
}
```

## `IMetadataParser<TData>`

The parser turns a file path into structured data. `parse` and the optional hooks
are the whole contract:

```typescript
interface IMetadataParser<TData> {
  parse(filePath: string, versionInfo: VersionInfo): Promise<TData>;
  validate?(data: TData): ValidationResult;
  getVizDependentFilePaths?(filePath: string): Promise<string[]>;
  setPlatformContext?(context: IPlatformContext): void;
  extractMetadataInfo?(data: TData): MetadataFileInfo | null;
}
```

- **`parse(filePath, versionInfo)`** — the core method. Note it takes a **file
  path and `VersionInfo`**, not raw content. The parser reads the file itself
  through the platform's file system.
- **`validate?`** — returns a `ValidationResult` (`{ valid, errors[], warnings[] }`).
- **`getVizDependentFilePaths?`** — files whose changes should trigger a
  re-visualization (e.g. related objects for a schema diagram).
- **`setPlatformContext?`** — receive the `IPlatformContext` (file system, logger)
  before parsing.
- **`extractMetadataInfo?`** — derive display labels (`{ label?, pluralLabel? }`)
  from already-parsed data. Returning `null` (or omitting the hook) means the file
  produces no metadata labels.

## `MetadataPluginInfo`

Self-describing metadata the framework uses for matching, ordering, and CSP:

```typescript
interface MetadataPluginInfo {
  id: string; // must match the plugin's folder name in the plugins repo
  name: string;
  displayName?: string;
  description?: string;
  author: string;
  filePatterns: string[]; // e.g. ['.object-meta.xml', '.field-meta.xml']
  priority?: number; // higher wins when multiple plugins match; default 0
  defaultEnabled?: boolean;
  trustedSources?: {
    // HTTPS-only Content-Security-Policy allow-lists
    scripts?: string[];
    styles?: string[];
    connect?: string[];
  };
}
```

`PluginManager.findVisualizerPluginForFile` sorts matches by `priority ?? 0`
descending, so a higher-priority plugin wins when patterns overlap.

## `IPlatformContext`

The platform abstraction handed to every plugin at `initialize`. It is the only
way plugin code touches the outside world — no direct `fs` or `vscode` imports.

```typescript
interface IPlatformContext {
  readonly fileSystem: IFileSystem;
  readonly logger: ILogger;
  readonly telemetry: ITelemetry;
  readonly pluginSettings?: Record<string, unknown>;
  readonly reactBuildsBasePath: string;
}
```

- **`fileSystem`** — see `IFileSystem` below.
- **`reactBuildsBasePath`** — where the compiled plugin React UIs live. The
  loader resolves `{reactBuildsBasePath}/{pluginId}/ui/` (constants:
  `PLUGINS_DIR='plugins'`, `REACT_UI_DIR_NAME='ui'`, `PLUGINS_DIST_DIR='dist'`).
- **`pluginSettings`** — the merged feature-flag object (see
  [Reference → Settings](../reference/index.md)).

### `IFileSystem`

The one interface a non-VS-Code host must implement (the web adapter takes it as
its single required option). It covers async file I/O **and** pure path utilities
so plugins never import Node `path`:

```typescript
interface IFileSystem {
  readFile(path): Promise<Result<string>>;
  writeFile(path, content): Promise<Result<void>>;
  exists(path): Promise<boolean>;
  getMetadata(path): Promise<Result<FileMetadata>>;
  readDirectory(dirPath): Promise<Result<Array<{ name: string; isFile: boolean }>>>;
  findFiles(pattern, maxResults?): Promise<Result<string[]>>;
  getWorkspaceRoot(): string | undefined;
  normalizePath(path): string;
  readonly separator: string;
  // path utilities
  basename(filePath, ext?): string;
  dirname(filePath): string;
  join(...segments): string;
  extname(filePath): string;
  parse(filePath): ParsedPath;
  relative(from, to): string;
  resolve(...segments): string;
  isAbsolute(filePath): boolean;
}
```

### `ILogger`

`debug` / `info` / `warn` / `error` / `success` / `log`, plus `setLevel` /
`getLevel` / `createChild`. `LogLevel` is an enum with lowercase string values.

## Supporting types

| Type               | Shape                                                   |
| ------------------ | ------------------------------------------------------- |
| `ValidationResult` | `{ valid, errors[], warnings[] }`                       |
| `MetadataFileInfo` | `{ readonly label?, readonly pluralLabel? }`            |
| `VersionInfo`      | `{ packageVersion?, sourceApiVersion? }`                |
| `PluginConfig`     | `{ pluginSettings? }` — passed to `getAllVisualizers()` |
| `PluginError`      | See [Error Handling](error-handling.md)                 |

:::note `PluginConfig` is not exported from the package root
`PluginConfig` lives in the contracts but is **not** re-exported from
`core-sdk`'s root `index.ts`. Import it from its contract path if you need it.
:::

Next: **[Host ↔ Plugin Communication](host-plugin-communication.md)**.
