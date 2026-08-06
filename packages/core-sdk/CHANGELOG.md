# Changelog

All notable changes to `@salesforce/metadata-core-sdk` will be documented in this file.

# 1.6.0

## Added

- We added the **vibe-edit "Select to Edit" selection feature** to core-sdk. The new `useVibeEdit` hook and its selection UI let a host turn a visualization into a selectable surface — users drag a marquee (or drill in) to pick individual elements, see a Select-to-Edit pill toggle, a selected state, and removable selection chips, then describe the change they want.
- We added the **SelectionGraph engine** as the single selection path in core-sdk. The engine produces a normalized `selectableNodes` list from a parser's projection and resolves a clicked element back to its node by a deterministic id lookup, so plugins adopt selection with almost no plugin-side code.
- We added **hover-to-highlight** for selectable elements, including finer-grained highlighting of nested selectables while a marquee drag is in progress, so users can see exactly what a selection will capture.
- We added an imperative **`toggle(type, id)`** to the `useVibeEdit` result, letting a host toggle an element's membership in the selection programmatically (for example from an off-canvas sidebar row).

## Changed

- We moved the vibe-edit React UI to a dedicated **`@salesforce/metadata-core-sdk/vibe-edit`** subpath so the package's main barrel stays Node/ESM-safe. Filesystem-only consumers (such as the visualization service) can import contracts and types from the main entry without pulling in React or CSS; only UI consumers import from the `/vibe-edit` subpath.
- We switched the marquee select-mode cursor to a **crosshair** and refined the selection styling — a panel-matched chip, a square toggle icon, and demo-aligned panel copy — so the select gesture reads consistently across the canvas and side panels.

## Fixed

- We hardened the vibe-edit host seam against **untrusted iframe and metadata input**, so a malicious or malformed message cannot drive the selection layer.
- We fixed the hover outline so it **clears when the selection overlay unmounts** and reports a consistent shape, avoiding a stuck highlight after the overlay closes.
- We fixed the selection chip so its **remove button stays visible when the selected element's name is long**, instead of being pushed out of view.
- We now populate **`SpatialContext.fileName`** so selection context carries the originating file name.

# 1.5.0

## Added

- We added a **design-system theme catalog** to core-sdk (`DESIGN_SYSTEM_THEMES`, `DesignSystemTheme`, `isDesignSystemTheme`, `designSystemCssFileName`) plus an authored **light theme** stylesheet. This lets non–VS Code hosts request light-mode visualizations while the dark theme remains the default. The light chart palette is tuned so every color clears WCAG contrast floors (graphical colors ≥ 3:1, body text ≥ 4.5:1 on white).

# 1.4.0

## Added

- We added a `displayName` field to **MetadataPluginInfo** so plugins can present a friendly, VS Code settings–specific label that differs from their internal `name` (falls back to `name` when omitted).
- We added a `defaultEnabled` field to **MetadataPluginInfo**, letting plugins declare whether they are enabled by default in VS Code settings (defaults to `true` when unspecified).

# 1.3.0

## Added

- We added a shared **`LegendPanel`** component that plugins can use to render a consistent legend popover with a header and item rows, each driven by a caller-provided icon node and label.
- We added a shared **`ZoomBar`** component built on React Flow that provides zoom-in, zoom-out, current-zoom display, and an optional legend toggle, so plugins get a uniform zoom and legend experience without re-implementing it.

# 1.2.1

## Fixed

- We fixed a regression where **`getPluginData`** could silently time out inside the VS Code webview. The host's `PLUGIN_DATA_RESPONSE` arrives with `event.source` set to a cross-realm `WindowProxy` of the webview itself, which previously failed our trusted-source check. We now accept `Window`-typed sources when running at the top level (no iframe parent), so VS Code plugins receive their initial data again. Sibling iframes and popups in the web-adapter case continue to be rejected.

# 1.2.0

## Added

- We added the **`MetadataFileInfo`** type and the **`extractMetadataInfo`** parser hook on `IMetadataParser`, so plugins can derive display labels (such as title and subtitle) directly from already-parsed metadata.
- We added **`onDataUpdate`** to `HostCommunicationUtils`, letting plugins subscribe to live `PLUGIN_DATA_UPDATE` messages from the host and refresh their UI without a full reload. Untrusted-origin updates are dropped automatically.
- We added the **`PLUGIN_DATA_UPDATE`** `WebviewMessageType` and a generic `PluginDataResponse<T>` payload, giving hosts a typed channel for pushing updated parsed metadata to a loaded plugin iframe.

## Fixed

- We fixed a security gap in **`getPluginData`** by applying the same trusted-origin check used by `onDataUpdate`. Sibling iframes, popups, and same-window self-posts can no longer race the host to resolve a plugin's initial data load with attacker-controlled content.

# 1.1.0

## Added

- We added **postMessage-based host–plugin communication** via the new `HostCommunicationUtils` module. Plugins can now call `getPluginData()` and `sendToHost()` from `@salesforce/metadata-core-sdk/utils/HostCommunicationUtils` to request parsed metadata and report errors, replacing the previous global-scope data injection pattern with a safer, message-driven API.
- We added new `WebviewMessageType` contracts (`REQUEST_PLUGIN_DATA`, `PLUGIN_DATA_RESPONSE`, `PLUGIN_ERROR`, `RETRY_VISUALIZATION`) so plugins and hosts share a typed communication protocol.

## Changed

- We simplified `ErrorBuilder` and related error setup handlers to make error reporting more consistent across plugins.
- We removed `ErrorBoundary` from the core SDK; it now lives in the plugins repo (`src/shared/components/ErrorBoundary.tsx`) where React UI concerns belong. Plugins should import `ErrorBoundary` from the plugins repo instead of core-sdk.

## Fixed

- We fixed several TypeScript type issues in the core SDK exports, telemetry interface, and XML parser utilities to improve type safety for plugin authors.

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
