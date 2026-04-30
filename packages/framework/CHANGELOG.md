# Changelog

All notable changes to `@salesforce/metadata-visualizer-core` will be documented in this file.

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
