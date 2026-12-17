# Changelog

All notable changes to `@salesforce/metadata-visualizer-web` will be documented in this file.

# 1.12.0

## Added

- We added the **`navy-dark`** design-system theme to `visualizeMetadata`, so hosts can pass `options.theme` as `'navy-dark'` alongside `'light'`.

## Changed

- We updated `@salesforce/metadata-core-sdk` to `^1.11.0` and `@salesforce/metadata-visualizer-core` to `^1.17.0`.

# 1.11.0

## Changed

- We updated `@salesforce/metadata-visualizer-core` to `^1.16.0`, which brings in the latest bundled plugins (`@salesforce/metadata-plugins` `^1.17.0`).

# 1.10.0

## Added

- We added the **Vibe Edit v2** release to the web adapter, bringing the host-controlled Vibe Edit experience to web hosts through the updated `@salesforce/metadata-core-sdk`, `@salesforce/metadata-visualizer-core` and bundled plugins.

# 1.9.0

## Changed

- We updated `@salesforce/metadata-visualizer-core` to `^1.14.0`.

# 1.8.0

## Added

- We added **`getAllVisualizablePlugins`** so hosts can list the enabled, loaded plugins, either from an existing engine (sync) or from `WebAdapterOptions` (async).

## Changed

- We updated `@salesforce/metadata-core-sdk` to `^1.9.0` and `@salesforce/metadata-visualizer-core` to `^1.13.0`.

# 1.7.0

## Fixed

- We fixed the **Agent Visualizer** (via the bundled plugins update) so non-fatal lint diagnostics from the AgentScript parser (currently `config-missing-default-agent-user`) no longer block visualization.

## Changed

- We updated the bundled `@salesforce/metadata-plugins` to `^1.10.0`, which upgrades the `@sf-agentscript/agentforce` parser to `^2.10.38`.

# 1.6.0

Maintenance release. No user-facing changes — this version aligns `@salesforce/metadata-visualizer-web` with the coordinated monorepo release.

# 1.5.0

## Added

- We added a **Permission Set Visualizer** (via the bundled plugins update) that renders Salesforce Permission Set metadata as an interactive diagram, so you can inspect object, field, and system-level permissions visually.

## Fixed

- We made the web iframe scrollbar auto-hiding instead of always-visible, so plugin visualizations blend more cleanly into embedding hosts.

# 1.4.0

## Added

- We added **SelectionGraph (vibe-edit) node forwarding on the live-update path**: `getUpdatedParsedMetadata` now includes `selectableNodes` on the `PLUGIN_DATA_UPDATE` message, mirroring the initial `PLUGIN_DATA_RESPONSE`, so a web/App Studio host driving file-watch updates keeps vibe-edit selection available across file changes. Plugins that don't opt into SelectionGraph are unaffected — the field stays undefined.

# 1.3.0

## Added

- We added a **Flow Visualizer** that renders Salesforce Flow metadata as an interactive diagram, so you can inspect flow elements, connectors, and decision paths visually.

## Changed

- We bumped the minimum required Node.js version to 22. Hosts embedding `@salesforce/metadata-visualizer-web` must run on Node.js 22 or later.

# 1.2.0

## Added

- We added a **light theme option** to `visualizeMetadata`, so hosts can render plugin visualizations in light mode to match their application's appearance instead of the default dark theme.

# 1.1.0

## Added

- We added an **Agent Visualizer** that renders agent script metadata as an interactive diagram, so you can explore agent's subagents, actions, and their relationships visually.

# 1.0.1 (2026-06-29)

First public release of the Web/HTTP SDK for the Salesforce Metadata Visualizer framework. It lets any HTTP-based host (custom web services, browser applications, demo pages) serve interactive plugin visualizations of Salesforce metadata by implementing a single filesystem interface.

## Added

- We added the **`WebVisualizationEngine`**, constructed through the async **`createWebVisualizationEngine({ fileSystem, telemetry? })`** factory, which loads and wires the visualization plugins so the engine is ready to use as soon as it resolves.
- We added a **single-interface integration model**: hosts implement only `IFileSystem` (from `@salesforce/metadata-core-sdk`) to bridge their project files into the framework. An optional `telemetry` hook is supported; everything else is handled internally.
- We added **`getPlugin(filePath)`** to resolve a metadata file path to its registered plugin synchronously, returning `PluginInfo` (or `null`) so hosts can decide what is visualizable before doing any work.
- We added **`visualizeMetadata(pluginId)`**, which generates a fully self-contained HTML UI shell with all assets (plugin JS/CSS and platform styles) inlined — ready for `<iframe>` embedding with zero additional HTTP requests. UI generation performs no metadata parsing.
- We added **`getParsedMetadata(filePath)`** to parse a metadata file into structured data without generating HTML — useful for REST endpoints, validation, and as the data source the loaded iframe requests over postMessage.
- We added **`getUpdatedParsedMetadata(filePath)`** to produce a ready-to-post update message, enabling live updates to an already-loaded visualization (e.g. from a file watcher) without a full reload.
- We added **`dispose()`** to release all engine resources on shutdown.
- We added **bundled plugin assets**: the React builds for the **FlexiPage Visualizer** and the **Schema (Data Model) Visualizer**, plus the platform design-system CSS, ship inside the package — so consumers get working visualizations with no runtime dependency on the plugins package.
- We added an **error-first API**: methods return structured `PluginError` values (with category, message, context, and stack trace) instead of throwing, and each call is concurrency-safe with per-request error isolation.
