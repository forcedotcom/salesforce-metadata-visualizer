---
sidebar_position: 1
title: Plugins
---

# The Plugins Repo

The visualizations don't live in this repo. They live in an **external**
repo — [`salesforce-metadata-plugins`](https://github.com/forcedotcom/salesforce-metadata-plugins),
published to npm as `@salesforce/metadata-plugins` — which this framework loads
at runtime. This is the single most important thing to understand about the
architecture: **the framework is a host; the plugins are the content.**

:::info Two repos, one team, one docs site
Our team owns **both** repos. This documentation covers both — the plugins repo
has its own [`README`](https://github.com/forcedotcom/salesforce-metadata-plugins#readme)
and `CLAUDE.md`, but the authoritative onboarding + architecture material lives
here.
:::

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
    AG["AgentVisualizer"]
  end
  PM -- "loadPlugins()" --> GAV
  GAV --> FP
  GAV --> SC
  GAV --> AG
  FP -. "IVisualizationPlugin" .-> PM
  SC -. "IVisualizationPlugin" .-> PM
  AG -. "IVisualizationPlugin" .-> PM
  ENG --> PM
```

## `getAllVisualizers`

```typescript
getAllVisualizers(config?: PluginConfig): IVisualizationPlugin[];
```

It returns `[new FlexipageVisualizer(), new SchemaVisualizer(), new AgentVisualizer()]`
and filters by the feature-flag settings — a plugin is excluded when
`settings[id] === false`. That's the whole enable/disable mechanism (opt-out:
everything is on unless a setting explicitly turns it off).

- **flexipage** — id `flexipage`, display name "Flexipages (Beta)", patterns `['.flexipage-meta.xml']`, `defaultEnabled: false` (the only plugin off by default), no explicit priority.
- **schema** — id `schema`, name "Salesforce Schema (Data Model) Visualizer", display name "Data Model", patterns `['.object-meta.xml', '.field-meta.xml']`, priority `10`.
- **agent** — id `agent`, name "Salesforce Agent Script Visualizer", display name "Agent Script", patterns `['.agent']`, priority `10`.

The plugins repo declares a **peer dependency** on
`@salesforce/metadata-core-sdk` (currently `^1.4.0`) — it shares the same
contracts this repo publishes. Its only runtime **dependency** is
`@sf-agentscript/agentforce` (the official AgentScript parser, used host-side by
the agent plugin).

## What's inside a plugin

Each plugin is a folder whose name **must match its plugin `id`**. It contains:

- A class implementing `IVisualizationPlugin` (metadata + `canHandle` + lifecycle).
- A parser implementing `IMetadataParser` (`parse`, and hooks like
  `extractMetadataInfo`).
- A React UI (`ui/`) built with **Vite** to `dist/plugins/{pluginId}/ui/`, which
  the host serves via `reactBuildsBasePath`.

Shared building blocks in the plugins repo (`src/shared/`) include:

- **`ErrorBoundary`** React component — reports render errors as `PLUGIN_ERROR`
  to the host via `ErrorBuilder` (category `Rendering`).
- **`createPluginApp` / `runPluginAppWhenReady`** bootstrap — subscribes to
  `onDataUpdate` **before** requesting initial data (latest-wins buffering),
  keys the React root by `filePath` (same file re-renders into the existing
  root to preserve state), and wraps render in `StrictMode` + `ErrorBoundary`.
- **UEM transformer registry** (`TransformerRegistry` + `UemBasedVisualizer`
  base class) — the flexipage plugin builds on this; first registered pattern
  match wins.
- **`matchesFilePattern`** pattern matcher — the `canHandle` primitive all three
  plugins share.

### Build & sync

`npm run build` is two-phase: `tsc` compiles TypeScript to `dist/`, then
`build:react-apps` runs Vite once per plugin (any folder with a `ui/index.html`)
into `dist/plugins/{pluginId}/ui/`. For local VS Code development,
`npm run vs:sync` copies the built plugins into the installed extension's
`dist/plugins/` directory; `vs:dev` builds, syncs, and watches.

## Live docs

The canonical, deeper "Metadata-Visualizer Plugins Onboarding" material is
maintained by the plugins team internally. This site links out to it rather than
duplicating it — ask your onboarding buddy for the current location.

Next: **[Authoring a Plugin](authoring-a-plugin.md)**.
