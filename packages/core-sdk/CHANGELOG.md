# Changelog

All notable changes to `@salesforce/metadata-core-sdk` will be documented in this file.

# 1.11.0

## Added

- We added a **navy-dark** design-system theme, so hosts can pass `theme: 'navy-dark'` to get the Builder Central navy dark look in the plugin UI.

## Changed

- We updated the **light** theme to declare `color-scheme: light`, so built-in browser controls match the light look.

# 1.10.0

## Added

- We added a **host-controlled Vibe Edit bridge** so an embedding host, such as Builder Central, can own the Select to Edit experience. The visualizer advertises its capabilities with `MV_READY`, the host claims the session with `MV_SET_EDIT_STATE`, and the visualizer reports the current selection with revisioned snapshots and stable node ids. The host can restore a selection with `MV_RESTORE_SELECTION`. The built-in chrome hides only after the host's claim is acknowledged, so older hosts keep working unchanged.
- We added a **selection anchor box** to the selection snapshot, plus **Builder Central selection styling**, so a host can position its own composer next to the selected elements.
- We added a **select-any-element hint toast** and a soft glow over every selectable element when Select to Edit is armed, so it's clear what can be picked.

## Changed

- We updated **marquee selection** so that when the host owns the edit session, clicking empty canvas no longer clears the selection. You can pan, zoom, and keep adding elements. Close, Escape, or leaving select mode still dismisses it.
- We updated **marquee selection** so a card is selected as a whole only when you frame at least 80% of it. If you cover less, you get the rows you dragged over. This rule is opt-in for host-controlled sessions, so VS Code and legacy hosts keep the existing 50% behavior.

## Fixed

- We fixed **host bridge input handling**. Host commands are now validated (allowed states, node id limits, session and instance checks), and acknowledgements no longer carry a stale selection.
- We fixed **selection snapshots** so each revision maps to exactly one selection and is sent once. A snapshot request for a different session is now rejected.
- We fixed **restoring a selection** so it never leaves the session locked, reports how many elements were restored, and is rejected when none can be resolved.
- We fixed the **Vibe Edit bridge in VS Code**. It stays inactive there, so the VS Code experience is unchanged.
- We fixed the **Select to Edit affordance styles** missing from the published package.

# 1.9.0

## Added

- We added an **iframe-to-host telemetry contract** and host relay so plugins can report aggregated usage events safely.
- We added **Vibe Edit telemetry** for selection and abandon events, with no prompt text or metadata names.

# 1.8.0

## Added

- We added **Vibe Editing for VS Code**, enabling users to select an element in a metadata visualization, describe the intended change in plain language, and send the contextual request to Agentforce Vibes.
- We added a Vibes-aligned **Select to Edit** composer that keeps the selected metadata context attached to the request and starts the Vibes workflow directly from the visualizer.

# 1.7.0

## Added

- We added a **by-id in-memory rendering seam**: parsers can implement the optional `parseContent(raw)` hook on `IMetadataParser` to visualize a structured payload without a file on disk, routed via `VisualizationEngine.visualizeData(raw, pluginId)`.
- We added **render correlation** via an optional `renderId` on `WebviewMessage`; `HostCommunicationUtils` filters stale `PLUGIN_DATA_RESPONSE` / `PLUGIN_DATA_UPDATE` messages against `window.__ExtensionHostExpectedRenderId` when the host installs one.
- We added the **`CLOSE_VISUALIZER`** `WebviewMessageType` and an optional `revision` counter on `PluginDataResponse`.

## Changed

- We reshaped **`PluginDataResponse.context`** into a discriminated union: `{ kind: 'file'; filePath; fileName }` or `{ kind: 'payload'; pluginId }`.

# 1.6.0

## Added

- We added the **vibe-edit "Select to Edit" selection feature** to core-sdk. The new `useVibeEdit` hook and its selection UI let a host turn a visualization into a selectable surface — users toggle a Select-to-Edit pill, drag a crosshair marquee (or drill in) to pick individual elements, see hover highlighting and a selected state, collect them as removable chips, then describe the change they want. Nested selectables are highlighted at a finer grain during a marquee drag so it's clear what a selection will capture.
- We added the **SelectionGraph engine** as core-sdk's selection path. The engine produces a normalized `selectableNodes` list from a parser's projection and resolves a clicked element back to its node by a deterministic id lookup, so plugins adopt selection with almost no plugin-side code. `useVibeEdit` also degrades gracefully — a host that produces no selectable nodes gets a plain, non-selectable diagram.
- We exposed the vibe-edit React UI from a dedicated **`@salesforce/metadata-core-sdk/vibe-edit`** subpath, keeping the package's main barrel Node/ESM-safe. Filesystem-only consumers (such as the visualization service) import contracts and types from the main entry without pulling in React or CSS; only UI consumers import from the `/vibe-edit` subpath. The `useVibeEdit` result includes an imperative `toggle(type, id)` so a host can toggle an element's selection programmatically (for example from an off-canvas sidebar row). The host seam validates untrusted iframe and metadata input so a malicious or malformed message cannot drive the selection layer.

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
