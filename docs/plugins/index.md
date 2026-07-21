---
sidebar_position: 1
title: Plugins
---

# The Plugins Repo

The visualizations don't live in this repo. They live in an **external**
repo — `salesforce-metadata-plugins`, published to npm as
`@salesforce/metadata-plugins` — which this framework loads at runtime. This is
the single most important thing to understand about the architecture: **the
framework is a host; the plugins are the content.**

## How the two repos interact

The framework's `PluginManager` has a hard static import of one function:

```typescript
import { getAllVisualizers } from '@salesforce/metadata-plugins';
```

At startup, `PluginManager.loadPlugins()` calls `getAllVisualizers(config?)`,
validates each returned plugin, initializes it with the platform context, and
registers it. From then on the framework only talks to plugins through the
[`IVisualizationPlugin` contract](../architecture/contracts.md) — it has no
knowledge of FlexiPages or schemas specifically.

```mermaid
flowchart LR
  subgraph This["salesforce-metadata-visualizer"]
    PM["PluginManager"]
    ENG["VisualizationEngine"]
  end
  subgraph Ext["salesforce-metadata-plugins (external)"]
    GAV["getAllVisualizers(config?)"]
    FP["FlexipageVisualizer"]
    SC["SchemaVisualizer"]
  end
  PM -- "loadPlugins()" --> GAV
  GAV --> FP
  GAV --> SC
  FP -. "IVisualizationPlugin" .-> PM
  SC -. "IVisualizationPlugin" .-> PM
  ENG --> PM
```

## `getAllVisualizers`

```typescript
getAllVisualizers(config?: PluginConfig): IVisualizationPlugin[];
```

It returns `[new FlexipageVisualizer(), new SchemaVisualizer()]` and filters by
the feature-flag settings — a plugin is excluded when `settings[id] === false`.
That's the whole enable/disable mechanism (opt-out: everything is on unless a
setting explicitly turns it off).

- **flexipage** — id `flexipage`, patterns `['.flexipage-meta.xml']`, no explicit priority.
- **schema** — id `schema`, name "Salesforce Schema (Data Model) Visualizer", patterns `['.object-meta.xml', '.field-meta.xml']`, priority `10`.

The plugins repo declares a **peer dependency** on
`@salesforce/metadata-core-sdk` (currently `^1.3.0`) — it shares the same
contracts this repo publishes.

## What's inside a plugin

Each plugin is a folder whose name **must match its plugin `id`**. It contains:

- A class implementing `IVisualizationPlugin` (metadata + `canHandle` + lifecycle).
- A parser implementing `IMetadataParser` (`parse`, and hooks like
  `extractMetadataInfo`).
- A React UI, compiled to a `ui/` build that the host serves via
  `reactBuildsBasePath`.

Shared building blocks in the plugins repo include the `ErrorBoundary` React
component, a `createPluginApp` / `runPluginAppWhenReady` bootstrap (which
subscribes to `onDataUpdate` **before** requesting initial data, with
latest-wins buffering), the UEM transformer registry, and a pattern matcher.

## Live docs

The canonical, deeper "Metadata-Visualizer Plugins Onboarding" material is
maintained by the plugins team internally. This site links out to it rather than
duplicating it — ask your onboarding buddy for the current location.

Next: **[Authoring a Plugin](authoring-a-plugin.md)**.
