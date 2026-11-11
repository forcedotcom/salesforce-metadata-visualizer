---
sidebar_position: 8
title: Telemetry
---

# Telemetry

Telemetry answers two different audiences. This page has a section for each:

1. **[How it works](#1-how-it-works-technical)** — the platform-agnostic `ITelemetry`
   contract, how the VS Code adapter delegates to the **Salesforce Core
   Extension**, and how plugins get the same capability for their own events.
2. **[What we capture](#2-what-we-capture)** — the concrete events the extension
   and the plugins emit today, and where the data lands.

---

## 1. How it works (technical)

### The `ITelemetry` contract

Like `IFileSystem` and `ILogger`, telemetry is a **platform abstraction** defined
in core-sdk ([`ITelemetry.ts`](https://github.com/forcedotcom/salesforce-metadata-visualizer/blob/main/packages/core-sdk/src/sdk/abstractions/services/ITelemetry.ts)).
Framework and plugin code only ever see this interface — never a concrete
telemetry backend. Its surface:

| Member                               | Purpose                                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------------------- |
| `sendEvent(name, props?, meas?)`     | Fire a structured, **low-cardinality** event with string dimensions + numeric measurements. |
| `sendException(name, error, props?)` | Report an error/exception.                                                                  |
| `startSpan(name, props?)`            | Begin a unit of work; the span auto-tracks duration until `end()`.                          |
| `withSpan(name, fn, props?)`         | Preferred span helper — runs `fn`, calls `end()` and records errors automatically.          |
| `createChild(defaultProps)`          | Derive a telemetry instance that stamps default properties on every event.                  |
| `isTelemetryEnabled()`               | Best-effort check of the user's telemetry preference.                                       |
| `dispose()`                          | Shutdown hook.                                                                              |

Two contract rules matter:

- **Telemetry is best-effort and MUST NOT throw.** A telemetry failure can never
  break a visualization.
- **Spans carry `status` + `durationMs` automatically.** `TelemetrySpan.end()`
  computes elapsed time and sets `status: 'success' | 'error'`; `recordError()`
  scrubs file paths out of the message and truncates it to 500 chars before it's
  attached.

core-sdk also ships `NoOpTelemetry` / `NoOpTelemetrySpan` — a complete no-op
implementation used on platforms that don't wire up telemetry (and the web
adapter today), so plugin code can call telemetry unconditionally.

### VS Code delegates to the Core Extension

The extension does **not** talk to Application Insights directly. It depends on
the **Salesforce Core Extension** (`salesforce.salesforcedx-vscode-core`) and
reuses its `TelemetryService` — which owns the App Insights connection, the
user's opt-out preference, and the common dimensions (`common.extname`, version,
etc.).

Two classes make this work:

- **[`CoreExtensionService`](https://github.com/forcedotcom/salesforce-metadata-visualizer/blob/main/packages/visualizer-vscode-ext/src/services/CoreExtensionService.ts)** —
  at activation, finds the Core Extension (listed in the manifest's
  `extensionDependencies`), activates it if needed, and grabs
  `services.TelemetryService.getInstance(extensionName)`. If Core is missing or
  its API shape is incompatible, it throws a clear error.
- **[`VSCodeTelemetryProvider`](https://github.com/forcedotcom/salesforce-metadata-visualizer/blob/main/packages/visualizer-vscode-ext/src/telemetry/VSCodeTelemetryProvider.ts)** —
  implements `ITelemetry` by delegating to Core's service:
  `sendEvent` → `sendCommandEvent`, `sendException` → `sendException`,
  `isTelemetryEnabled` → `isTelemetryExtensionConfigurationEnabled`. Every call
  is wrapped in try/catch so telemetry can't break functionality, and
  `createChild` returns a new provider that merges default props.

```mermaid
flowchart LR
  subgraph Plugin["Plugin (parser)"]
    PT["telemetry.withSpan('agent.parse', …)"]
  end
  subgraph FW["framework"]
    FT["engine spans + events"]
  end
  subgraph Ext["visualizer-vscode-ext"]
    VP["VSCodeTelemetryProvider<br/>(implements ITelemetry)"]
    CES["CoreExtensionService"]
  end
  Core["Salesforce Core Extension<br/>TelemetryService"]
  AI["Azure Application Insights<br/>customEvents table"]

  PT -->|ITelemetry| VP
  FT -->|ITelemetry| VP
  VP --> CES
  CES -->|sendCommandEvent| Core
  Core --> AI
```

Because the provider flows through `IPlatformContext.telemetry`, respecting the
user's opt-out is automatic: if the user disabled telemetry in VS Code, Core's
service drops the events — the visualizer needs no special handling.

### How plugins get telemetry

Plugins never construct a telemetry object. They receive one through the
platform context in `initialize()` / `setPlatformContext()`:

```typescript
setPlatformContext(context: IPlatformContext): void {
  this.telemetry = context.telemetry.createChild({ component: 'AgentParser' });
}
```

`createChild` stamps a default property (here `component`) on every event the
plugin emits, so a plugin's events are attributable without it having to repeat
context. From there a plugin can `withSpan(...)` around its parse, `sendEvent(...)`
for milestones, or `sendException(...)` for failures — the exact same API the
framework uses. This is the extension point: **any telemetry a plugin team wants
is a `context.telemetry` call away**, and it rides the same Core Extension
pipeline with the same privacy guarantees. No plugin-specific setup, no direct
App Insights dependency.

:::warning Keep it low-cardinality and PII-free
Events are for structured, low-cardinality signals. Plugin authors must not put
customer data in them — e.g. the Agent parser deliberately **never** ships the
`.agent` filename in telemetry (filenames are customer-authored and can leak
product names); it keeps the filename only in host-side error chrome. Follow the
same rule for any new event.
:::

---

## 2. What we capture

The extension publishes to **Azure Application Insights** (the `customEvents`
table); o11y endpoints are not wired up yet. The authoritative interpretation
guide — with KQL queries, product-requirement mapping, and charts — is the
**[Product Metrics Guide](https://docs.google.com/document/d/1r0MuJo5kZEL0wyXAEll8EhrfptmUn77u3lXLtUBsefg/edit)**
Google Doc. The inventory below is reconciled against what the code actually
emits.

:::info Querying in Application Insights
The event name is **not** the top-level `name` column — it's in
`customDimensions['commandName']`. Always scope queries with
`customDimensions['common.extname'] == 'salesforcedx-metadata-visualizer-vscode'`
and read properties via bracket notation. String dimensions live in
`customDimensions`; numeric metrics in `customMeasurements`.
:::

### Sessions

A **session** is one visualization panel's lifecycle (open → close). Every event
in a session shares a `sessionId` of the form `viz_{uuid}` (generated with
`crypto.randomUUID()`), so a user's journey can be reconstructed end to end.

| Event                      | Fires when                                                 | Key fields                                                                                                                                   |
| -------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `session.started`          | A new visualization panel is created                       | `sessionId`, `fileExtension`, `metadataType`, `pluginId`, `autoLoadVisualization`                                                            |
| `session.fileSwitch`       | The panel switches to a different file in the same session | `sessionId`, `previousFileExtension`, `newFileExtension`, `previousPluginId`, `newPluginId`, `timeOnPreviousFileMs`                          |
| `session.contextPreserved` | Editor changes file but the panel stays put                | `sessionId`, `reason` (`autoloadDisabled` \| `fileNotVisualizable`), `preservedPluginId`, `preservedFileExtension`, `newEditorFileExtension` |
| `session.ended`            | The panel is closed                                        | `sessionId`, `endReason`, `sessionDurationMs`, `filesVisualized`                                                                             |

### Commands & panel

| Event              | Fires when                                            | Key fields                                    |
| ------------------ | ----------------------------------------------------- | --------------------------------------------- |
| `command.executed` | A visualization command runs successfully             | `commandId`, `entryPoint`, `executionTimeMs`  |
| `command.error`    | A visualization command fails                         | `commandId`, `executionTimeMs`                |
| `panel.moved`      | User drags the viz panel to a different editor column | `fromColumn`, `toColumn`, `totalEditorGroups` |

`entryPoint` attributes the UI surface: `editorTitle`, `contextMenu`,
`commandPalette`, or `externalExtension` (e.g. Agentforce triggering it).

### Settings

| Event               | Fires when                             | Key fields               |
| ------------------- | -------------------------------------- | ------------------------ |
| `settings.snapshot` | Once per window (extension activation) | `autoLoadVisualization`  |
| `settings.changed`  | User changes a visualizer setting      | `settingKey`, `newValue` |

"Sync mode" = `autoLoadVisualization: true`; "Decoupled mode" = `false`.

### Framework & extension lifecycle (spans / exceptions)

These come from the framework and activation path, mostly as **spans** (so they
carry `durationMs` + `status`) or exceptions:

| Event / span                            | Kind      | Meaning                                                 |
| --------------------------------------- | --------- | ------------------------------------------------------- |
| `extension.activate`                    | span      | Extension activation timing                             |
| `extension.activation_failed`           | exception | Activation failed                                       |
| `plugins.load` / `plugin.load`          | span      | Loading the plugin set / an individual plugin           |
| `plugin.loaded`                         | event     | A plugin registered successfully                        |
| `plugin.initialize`                     | span      | A plugin's `initialize()` timing                        |
| `plugin.load_error`                     | exception | A single plugin failed to load (others continue)        |
| `plugins.load_fatal`                    | exception | The whole plugin-load step failed                       |
| `visualization` / `visualization.parse` | span      | End-to-end visualize + parse timing                     |
| `visualization.rendered`                | event     | A visualization rendered (`totalTimeMs`, `parseTimeMs`) |
| `visualization.error`                   | exception | Visualization failed                                    |
| `webview.messageHandler.error`          | exception | A webview postMessage handler threw                     |

### Plugin-emitted events

Because plugins share the same `ITelemetry`, their events land in the same table.
Current plugin events:

| Plugin | Event                                                   | Meaning                                                                      |
| ------ | ------------------------------------------------------- | ---------------------------------------------------------------------------- |
| schema | `schema.parse` (span)                                   | Parse + discovery timing for the data model                                  |
| schema | `schema.discovery_complete`                             | Object/field discovery finished (counts)                                     |
| schema | `schema.object_parse_error`, `schema.field_parse_error` | A non-trigger object/field failed to parse (skipped, counted)                |
| agent  | `agent.parse` (span)                                    | Parse timing (`sourceLength`, `subagentCount`)                               |
| agent  | `agent.parse_complete`                                  | Successful parse (`subagentCount`)                                           |
| agent  | `agent.parse_error`                                     | `.agent` file had parse errors (blocks visualization; `errorCount`)          |
| agent  | `agent.parse_incomplete`                                | Parsed OK but produced an `empty` or `no_edges` graph (extractor lag signal) |

### Deferred

Per the metrics guide, two areas are **not** fully implemented yet:

- **Error attribution** (framework-vs-plugin, crash/timeout/compile categories) —
  `visualization.error` / `command.error` capture errors today, but detailed
  attribution is deferred.
- **Performance latency / time-to-first-render** — `visualization.rendered`
  tracks `totalTimeMs` / `parseTimeMs`, but full TTFR including webview paint
  time is deferred.

### Accessing the data

Reading the Application Insights data requires Azure/Falcon access — it's gated
and takes ~1–2 weeks to provision. The full walkthrough (IDM qualifications,
Falcon-Prod credentials, `AZ-AppInsights-General` role, the "Tooling App Insights
(PROD)" subscription, and portal login via `username@azure.salesforce.com`) is in
the **[DX Telemetry — Azure Application Insights Access](https://docs.google.com/document/d/1mHWon34OUj67CnKUdGGB7nrpTtDBx_9OcUhl79tVF-A/edit)**
Google Doc. Start that request early if you'll need to query metrics.
