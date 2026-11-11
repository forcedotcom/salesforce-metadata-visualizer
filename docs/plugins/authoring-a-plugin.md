---
sidebar_position: 2
title: Authoring a Plugin
---

# Authoring a Plugin

This walks through building a new visualization plugin in the external
`salesforce-metadata-plugins` repo. The plugin implements a handful of
[core-sdk contracts](../architecture/contracts.md); the framework does the rest.

:::info Verify against a real plugin
The best reference is a shipped plugin. Read `schema` and `flexipage` in the
plugins repo alongside this guide — if anything here disagrees with those, they
win.
:::

## 1. Create the plugin folder

Create a folder whose name **exactly matches** the plugin `id` you'll declare.
The `id` is used to resolve the compiled UI at
`{reactBuildsBasePath}/{id}/ui/`, so a mismatch means the UI won't load.

## 2. Implement the parser

The parser turns a file path into structured data:

```typescript
import type { IMetadataParser, VersionInfo } from '@salesforce/metadata-core-sdk';

class MyParser implements IMetadataParser<MyData> {
  async parse(filePath: string, versionInfo: VersionInfo): Promise<MyData> {
    // read the file through the platform file system, return structured data
  }

  // optional hooks
  validate(data: MyData) {
    return { valid: true, errors: [], warnings: [] };
  }

  extractMetadataInfo(data: MyData) {
    return { label: 'My Thing', pluralLabel: 'My Things' };
  }
}
```

Remember `parse` receives a **file path and `VersionInfo`**, not raw content — it
reads the file itself. If your visualization depends on other files (as the
schema plugin depends on related objects), implement `getVizDependentFilePaths`
so the host re-visualizes when they change. If you need the platform context
(file system, logger) inside the parser, implement `setPlatformContext`.

## 3. Implement the plugin class

```typescript
import type {
  IVisualizationPlugin,
  IPlatformContext,
  MetadataPluginInfo,
} from '@salesforce/metadata-core-sdk';

class MyVisualizer implements IVisualizationPlugin<MyData> {
  readonly parser = new MyParser();

  getMetadataPluginInfo(): MetadataPluginInfo {
    return {
      id: 'my-thing', // must match the folder name
      name: 'My Thing Visualizer',
      author: 'Your Team',
      filePatterns: ['.mything-meta.xml'],
      priority: 0, // higher wins when patterns overlap
    };
  }

  canHandle(filePath: string): boolean {
    return filePath.endsWith('.mything-meta.xml');
  }

  async initialize(context: IPlatformContext): Promise<void> {
    // wire up anything that needs the platform context
  }

  dispose(): void {
    // optional cleanup
  }
}
```

`PluginManager` validates `id`, `name`, `author`, and `filePatterns` at load time
(it does **not** validate a version), then validates the parser and `canHandle`.

## 4. Build the React UI

Build your UI into the plugin's `ui/` directory. Use the shared bootstrap
(`createPluginApp` / `runPluginAppWhenReady`) so your app:

- subscribes to `onDataUpdate` **before** requesting initial data (no missed
  updates), and
- receives its data over the [postMessage protocol](../architecture/host-plugin-communication.md)
  via `getPluginData()` rather than from global scope.

Wrap your tree in the shared `ErrorBoundary` so render failures surface as
structured errors instead of a blank frame.

## 5. Register it

Add your plugin to `getAllVisualizers()` so the framework picks it up:

```typescript
export function getAllVisualizers(config?: PluginConfig): IVisualizationPlugin[] {
  const all = [new FlexipageVisualizer(), new SchemaVisualizer(), new MyVisualizer()];
  const settings = config?.pluginSettings ?? {};
  return all.filter((p) => settings[p.getMetadataPluginInfo().id] !== false);
}
```

The `settings[id] !== false` filter gives you the opt-out feature-flag behavior
for free — the plugin is enabled unless a user setting turns it off.

## 6. Content-Security-Policy (if you load external resources)

If your UI needs to load scripts/styles or connect to hosts, declare them in
`trustedSources` on your `MetadataPluginInfo` (`scripts`, `styles`, `connect`).
These are **HTTPS-only** allow-lists — the host builds the webview CSP from them.

## 7. Test and ship

Build the plugins repo, then build this repo's framework/adapters against it (see
[Environment Setup](../getting-started/setup.md) for the ordering), press F5, and
open a file matching your `filePatterns`. Once it works, follow the plugins repo's
own contribution and release process.
