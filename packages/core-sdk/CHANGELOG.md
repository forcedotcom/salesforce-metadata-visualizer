# Changelog

All notable changes to `@salesforce/metadata-core-sdk` will be documented in this file.

# 2.0.0

## Added

- We added `getPluginData` and `sendToHost` utilities (exported from `@salesforce/metadata-core-sdk`) so plugins can request their metadata and communicate with the host webview using a platform-agnostic postMessage bridge instead of relying on globals injected into the webview.
- We added new `WebviewMessage` and `PluginDataResponse` types to formalize the host-plugin message contract.

## Changed

- **Breaking:** We removed the `@salesforce/metadata-core-sdk/react` subpath export and the `ErrorBoundary` export. The core SDK no longer ships React components; plugins should provide their own error boundary (the plugins repo now owns this at `src/shared/components/ErrorBoundary.tsx`). This keeps the SDK framework-agnostic.
- **Breaking:** We removed `WebviewMessageTypeValue` from the public exports. Use `WebviewMessageType` and the new `WebviewMessage` type instead.

## Fixed

- We fixed a type error where `setPlatformContext` leaked into `IMetadataParser`, cleaning up the parser contract.

# 1.0.0

## Added

- We added the core plugin contracts (`IVisualizationPlugin`, `IMetadataParser`) that define how visualization plugins interact with the framework.
- We added platform abstractions (`IPlatformContext`, `IFileSystem`, `ILogger`, `ITelemetry`) so plugins stay platform-agnostic and can run in any host environment.
- We added a shared XML parser (`SalesforceXMLParser`) for parsing Salesforce metadata files consistently across all plugins.
- We added a design system module with design tokens (colors, spacing, typography) that plugins can import via `@salesforce/metadata-core-sdk/design-system` to match the Salesforce look and feel.
- We added React utilities via `@salesforce/metadata-core-sdk/react` for plugins that render interactive UIs.
- We added a structured error handling system (`ErrorBuilder`, `ErrorBoundary`, `setupErrorHandlers`) for consistent error reporting across the plugin ecosystem.
- We added webview messaging contracts (`WebviewMessageType`) for communication between plugins and the host platform.
- We added test helpers via `@salesforce/metadata-core-sdk/test-helpers` to make it easy for plugin authors to write unit tests.
- We added telemetry support with `TelemetrySpan` for capturing performance metrics in plugin operations.
