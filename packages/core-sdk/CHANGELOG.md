# Changelog

All notable changes to `@salesforce/metadata-core-sdk` will be documented in this file.

# 1.4.0

## Added

- We added a `displayName` field to **MetadataPluginInfo** so plugins can present a friendly, VS Code settings–specific label that differs from their internal `name` (falls back to `name` when omitted).
- We added a `defaultEnabled` field to **MetadataPluginInfo**, letting plugins declare whether they are enabled by default in VS Code settings (defaults to `true` when unspecified).

# [1.3.0](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/compare/core-sdk@1.2.1...core-sdk@1.3.0) (2026-06-25)

## [1.2.1](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/compare/core-sdk@1.2.0...core-sdk@1.2.1) (2026-06-08)

### Bug Fixes

- **core-sdk:** trust VS Code webview self-sourced messages in HostCommunicationUtils ([#83](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/issues/83)) ([8c9bab0](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/8c9bab0357caee197cbcaa9cf67bc93ff62c35ec))

# [1.2.0](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/compare/core-sdk@1.1.0...core-sdk@1.2.0) (2026-06-04)

### Bug Fixes

- addressing review comments ([c7a57c6](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/c7a57c6460949a52bde9109cc1efea2ad4ee77de))

### Features

- using postMessage to communicate between host and webview for plugin data ([ba8d75c](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer/commits/ba8d75c033319c87f1318dc4ba81f71986e9c8c2))
