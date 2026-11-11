---
sidebar_position: 1
title: Features
---

# Features

What the Metadata Visualizer does today. The framework itself is metadata-type
agnostic — the actual visualizations come from the shipped plugins in the
external [plugins repo](../plugins/index.md). This page covers all of them.

## Shipped visualizations

`@salesforce/metadata-plugins`'s `getAllVisualizers()` returns exactly **three**
plugins today:

### Schema (Data Model) visualizer

- **Plugin id:** `schema`
- **File patterns:** `*.object-meta.xml`, `*.field-meta.xml`
- **Priority:** `10`
- **What it does:** renders an **entity-relationship diagram** of your data model.
  Its parser discovers all objects in the workspace (via `findFiles`), then walks
  relationships breadth-first to build `{ objects, relationships, metadata }`.
  Opening any one object/field file gives you the model it belongs to, not just
  that single file.

### FlexiPage visualizer

- **Plugin id:** `flexipage`
- **File patterns:** `*.flexipage-meta.xml`
- **Default:** **disabled** (`defaultEnabled: false`) — turn it on via
  `enabledPlugins` (display name "Flexipages (Beta)").
- **What it does:** renders a **page-layout view** of a Lightning FlexiPage. Its
  parser reads the file and runs it through a transformer registry to produce a
  UEM (a normalized UI model the React layer draws).

### Agent Script visualizer

- **Plugin id:** `agent`
- **File patterns:** `*.agent`
- **Priority:** `10`
- **What it does:** renders an **interactive topic/overview graph** of an
  AgentScript (`.agent`) file — a three-tier layout of **meta → start_agent →
  subagents** drawn with React Flow + dagre. Clicking a subagent opens a detail
  panel with its actions and reasoning. Parsing is done **host-side** with the
  official `@sf-agentscript/agentforce` parser (the pure-JS backend — no WASM),
  which ships a small pre-built JSON graph to the webview so it boots fast. It
  accepts both v66 `subagent` and the deprecated v65 `topic` keywords; a file
  with parse errors fails the plugin rather than rendering an empty graph.

:::note The manifest can look stale
`dist/plugin-manifest.json` in the plugins repo may list other types (flow,
object, permissionset, …). Ignore it — the authoritative list is whatever
`getAllVisualizers()` returns, which is the three plugins above.
:::

## Extension capabilities

### Auto-load on file switch

The `salesforce.metadataVisualizer.autoLoadVisualization` setting (default
**off**) controls whether the visualization opens automatically when you switch
to a supported metadata file. With it off, you invoke the visualizer explicitly.

### Visualization modes

Two rendering modes exist; **Pro Code** (text editor + side panel) is the active
default. See [Visualization Modes](../architecture/visualization-modes.md).

### Feature-flag toggles

Individual plugins can be enabled/disabled per user via
`salesforce.metadataVisualizer.enabledPlugins` (keyed by display name), and
plugin teams can expose development flags via
`salesforce.metadataVisualizer.advanced` (keyed `pluginId.flagName`). See
[Reference → Settings](../reference/index.md) for the full list and precedence
rules.

### Commands

The extension contributes these commands (all under the `sf.metadata.viz.*`
namespace): `listPlugins`, `showVisualizer`, `visualizeFullScreen`,
`getVisualizerInfo`, `showVisualizerFromEditorTitle`.

### Error states

When something goes wrong, the webview shows a dedicated error state with **retry**,
**copy stack trace**, and **open settings** actions rather than failing silently.
See [Error Handling](../architecture/error-handling.md).

## Headless / web use

Everything above (minus the VS Code chrome) is also available headless through the
[Web SDK](../architecture/web-sdk.md) for non-editor hosts.
