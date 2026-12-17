# Changelog

All notable changes to `@salesforce/metadata-visualizer-core` will be documented in this file.

# 1.17.0

## Changed

Maintenance release. We updated the `@salesforce/metadata-core-sdk` dependency to `^1.11.0`. There are no other changes.

# 1.16.0

## Changed

Maintenance release. We updated the `@salesforce/metadata-plugins` dependency to `^1.17.0`. There are no other changes.

# 1.15.0

## Changed

Maintenance release. We updated the `@salesforce/metadata-core-sdk` and `@salesforce/metadata-plugins` dependencies to their latest versions. There are no other changes.

# 1.14.0

## Changed

Maintenance release. No user-facing changes — this version aligns `@salesforce/metadata-visualizer-core` with the coordinated monorepo release.

# 1.13.0

## Changed

Maintenance release. No user-facing changes — this version aligns `@salesforce/metadata-visualizer-core` with the coordinated monorepo release.

# 1.12.0

## Added

- We added **Vibe Editing for VS Code**, enabling the visualization host to send a selected metadata element and a plain-language request directly to Agentforce Vibes, then refresh the visualization when the metadata changes.

# 1.11.0

## Added

- We added `getVisualizerPluginById()` and `visualizeData(raw, pluginId)` on `VisualizationEngine` — so hosts can render a typed payload through a plugin without a file on disk.
- We added `payloadOnly` plugin support: plugins with no file patterns.

# 1.10.0

Maintenance release. No user-facing changes — this version aligns `@salesforce/metadata-visualizer-core` with the coordinated monorepo release.

# 1.9.0

Maintenance release. No user-facing changes — this version aligns `@salesforce/metadata-visualizer-core` with the coordinated monorepo release.

# 1.8.0

Maintenance release. No user-facing changes — this version aligns `@salesforce/metadata-visualizer-core` with the coordinated monorepo release.

# 1.7.0

Maintenance release. No user-facing changes — this version aligns `@salesforce/metadata-visualizer-core` with the coordinated monorepo release.

# 1.6.0

## Added

- We added the **SelectionGraph (vibe-edit) producer** to the visualization engine. When a plugin parser opts in via the new `getSelectableNodes()` hook, the framework projects the parsed metadata into a normalized `selectableNodes` list and returns it on the visualization result — a single, platform-agnostic source that both the VS Code host and the web/App Studio path forward verbatim, so plugins adopt Select-to-Edit selection with almost no host-side wiring.
- We made the selection path **degrade gracefully and never break rendering**: a parser that doesn't implement the hook simply produces no nodes (the field is omitted and vibe-edit stays off downstream), and a hook that throws is downgraded to a warning rather than failing the whole visualization.

# 1.5.0

## Changed

- We bumped the minimum required Node.js version to 22. Hosts embedding `@salesforce/metadata-visualizer-core` must run on Node.js 22 or later.

# 1.4.0

Maintenance release. No user-facing changes.

# 1.3.0

## Added

- We added `PluginManager.getPluginDisplayNameToIdMap()`, a static method that returns a map of plugin display names (falling back to the plugin name when no display name is set) to their plugin IDs. This lets hosts resolve user-facing plugin labels back to plugin IDs — for example, to auto-generate the `enabledPlugins` settings from the registered plugins.

# 1.2.0

## Changed

- We rebuilt `ErrorManager` as a pure event bus with multi-subscriber support and optional `invocationId` filtering, so consumers can subscribe to error streams instead of polling state. The previous `getErrors`/`clearErrors` storage API is gone — listeners are now the single way to observe errors.
- We threaded an optional `invocationId` through `VisualizationEngine.visualize()` and every internal error report, so platform adapters serving concurrent requests (e.g., the web adapter) can isolate errors per call instead of bleeding them across requests.

## Added

- We added metadata label derivation in `VisualizationEngine`: when a parser implements `extractMetadataInfo`, the engine now surfaces those labels back through the visualization result so hosts can render file-specific titles and subtitles without re-parsing.

# 1.1.0

## Changed

- We switched host-to-plugin data delivery from global-scope injection to `postMessage`, so `HtmlVizGenerator` no longer bakes parsed metadata into the generated HTML. Plugins now request their data at runtime via the host communication bridge, which is more secure and lets plugins handle data updates dynamically.
- We streamlined `PluginManager` and `VisualizationEngine` so the registered plugin's `metadata` is guaranteed to be present after validation, removing several `(plugin as any).metadata` casts in framework internals.

## Added

- We exported a new `RegisteredPlugin` type that models a plugin after framework validation, giving consumers a typed view where `metadata` is guaranteed to be set.

# 1.0.1

## Fixed

- We fixed the `@salesforce/metadata-plugins` dependency which was not getting referenced to npm registry version (`^1.0.0`).

# 1.0.0

## Added

- We added `VisualizationEngine`, the main entry point that takes a metadata file path, discovers the matching plugin, parses the file, and returns rendered HTML ready for display.
- We added `PluginManager` for managing the full plugin lifecycle — loading plugins from `@salesforce/metadata-plugins`, validating metadata contracts, initializing plugins with platform context, and matching files to the best plugin by priority.
- We added `HtmlVizGenerator` that takes a plugin's React build output and parsed metadata, then generates a complete HTML document for rendering in any webview or browser.
- We added `ErrorManager`, a central error service that plugins and the engine use to report, clear, and subscribe to errors in a structured way.
- We added plugin configuration support so that individual plugins can be enabled or disabled at runtime via `PluginConfig.pluginSettings`.
- We added telemetry integration with `TelemetrySpan` support for capturing performance metrics during plugin operations.
- We added version info resolution so parsers receive project version context alongside the file content.
