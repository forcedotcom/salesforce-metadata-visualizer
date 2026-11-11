---
sidebar_position: 1
title: Architecture Overview
---

# Architecture Overview

The Metadata Visualizer is a monorepo of four packages plus one **external**
plugins repo loaded at runtime. This page explains the pieces, the strict
dependency direction, and how a metadata file becomes a diagram.

:::info Canonical design doc
The full design rationale — the previewer-vs-visualizer distinction, design
goals, the seven end-to-end execution phases, plugin bundling strategy, and
third-party visualizer support — lives in the
**[Metadata-Visualizer Framework Design](https://docs.google.com/document/d/1llfetMZeeLjodnp1pC8Amnov7UJQY1EJy5HuR-brf9Y/edit)**
Google Doc. This page distills the parts you need day-to-day and stays verified
against the code; the design doc is the deeper "why."
:::

## The four packages

| Package                           | npm name                                  | Role                                                                                           |
| --------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `packages/core-sdk`               | `@salesforce/metadata-core-sdk`           | Shared contracts, types, and platform abstractions. **No framework or `vscode` dependencies.** |
| `packages/framework`              | `@salesforce/metadata-visualizer-core`    | Plugin lifecycle + the platform-agnostic visualization engine.                                 |
| `packages/visualizer-vscode-ext`  | `salesforcedx-metadata-visualizer-vscode` | The VS Code extension — the platform adapter for the editor.                                   |
| `packages/visualizer-web-adapter` | `@salesforce/metadata-visualizer-web`     | The web/HTTP SDK — the platform adapter for browsers and web hosts.                            |

Plus the external repo:

| Repo                                                                                        | npm name                       | Role                                                                                                            |
| ------------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| [`salesforce-metadata-plugins`](https://github.com/forcedotcom/salesforce-metadata-plugins) | `@salesforce/metadata-plugins` | The per-metadata-type renderers (FlexiPage, Schema, Agent Script). Loaded at runtime via `getAllVisualizers()`. |

## Dependency direction

Dependencies point **inward** to `core-sdk`. Architecture tests enforce that no
package reaches "up" or "sideways" across this boundary.

```mermaid
flowchart TD
  CS["core-sdk<br/><i>contracts, types, abstractions</i>"]
  FW["framework (viz-core)<br/><i>PluginManager, VisualizationEngine, ErrorManager</i>"]
  EXT["visualizer-vscode-ext<br/><i>extends the engine</i>"]
  WEB["visualizer-web-adapter<br/><i>composes the engine</i>"]
  PL["@salesforce/metadata-plugins<br/><i>external — FlexiPage, Schema, Agent Script</i>"]

  FW --> CS
  EXT --> FW
  WEB --> FW
  PL -. "peerDependency" .-> CS
  FW -. "imports getAllVisualizers() at runtime" .-> PL
```

Two things worth noting:

- **`vscode-ext` _extends_ the engine; `web-adapter` _composes_ it.** The VS Code
  engine is a subclass (`VSCodeVisualizationEngine extends VisualizationEngine`);
  the web engine holds a framework instance as a field. Same core, two adapter
  styles.
- **The framework has a hard static import of `getAllVisualizers`** from
  `@salesforce/metadata-plugins`. The plugin _set_ is external and swappable, but
  the framework depends on that entry point existing.

## How a file becomes a diagram

When you open a supported metadata file, this is the path from bytes to pixels:

```mermaid
sequenceDiagram
  participant U as User / Host
  participant Eng as VisualizationEngine
  participant PM as PluginManager
  participant P as Plugin (parser)
  participant UI as Plugin React UI (iframe)

  U->>Eng: visualize(filePath)
  Eng->>PM: findVisualizerPluginForFile(filePath)
  PM-->>Eng: matched plugin (highest priority)
  Eng->>P: parser.parse(filePath, versionInfo)
  P-->>Eng: parsed data (+ optional validate)
  Eng-->>U: VisualizationResult { plugin, data, rendered.html }
  U->>UI: mount plugin UI shell
  UI->>U: REQUEST_PLUGIN_DATA (postMessage)
  U-->>UI: PLUGIN_DATA_RESPONSE { data, context, fileId }
  UI->>UI: render diagram
```

The key design point: **the framework knows nothing about how to draw any
specific metadata type.** It matches a file to a plugin, asks the plugin's parser
to turn the file into structured data, and hands both to a platform adapter. The
plugin's React UI — living in the external plugins repo — does the drawing, and
it pulls its data over a `postMessage` channel rather than having it injected
into global scope.

## Where to go next

- **[Contracts & Interfaces](contracts.md)** — the exact TypeScript contracts every plugin implements.
- **[Host ↔ Plugin Communication](host-plugin-communication.md)** — the `postMessage` protocol and trust model.
- **[Error Handling](error-handling.md)** — `ErrorBuilder`, the `ErrorManager` event bus, and per-request isolation.
- **[Visualization Modes](visualization-modes.md)** — Pro Code vs Easy mode, and the webview templates.
- **[Web SDK](web-sdk.md)** — running the whole thing headless in any HTTP host.
- **[Packaging & Bundling](packaging-and-bundling.md)** — how the external plugins repo is consumed and shipped inside the `.vsix` and the npm package.
- **[Telemetry](telemetry.md)** — the `ITelemetry` contract, delegation to the Salesforce Core Extension, and what events we capture.
