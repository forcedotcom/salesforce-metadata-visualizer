---
name: telemetry-kql
description: Write and debug KQL queries for the Metadata Visualizer extension's Application Insights telemetry, explain the telemetry event model, and guide adding new instrumentation. Use for anything involving KQL, Kusto, Application Insights, customEvents, product metrics, or the extension's session/command/settings/panel telemetry events.
---

# Telemetry & KQL

Helps you (1) write correct **KQL** queries against this extension's telemetry, (2) understand what events exist and what they mean, and (3) add new instrumentation the right way.

**Ground rule — no invention.** Only use event names, properties, and table columns that appear in the [event catalog](references/event-catalog.md) or that you have confirmed in the source files linked below. If a name isn't in either place, say so and verify against the code before writing a query — never guess an event, field, or column. See [Anti-assumption guardrail](#anti-assumption-guardrail).

## Telemetry architecture (this repo)

Telemetry flows through a platform-agnostic abstraction into Application Insights. The extension does **not** talk to App Insights directly:

```
plugin / framework code
  → ITelemetry (core-sdk abstraction)
    → VSCodeTelemetryProvider (vscode-ext implementation)
      → Salesforce Core extension TelemetryService  (salesforce.salesforcedx-vscode-core)
        → Application Insights  (customEvents table)
```

Key locations (verify against these — do not re-document them):

- `packages/core-sdk/src/sdk/abstractions/services/ITelemetry.ts` — the `ITelemetry` / `ITelemetrySpan` contract, `TelemetrySpan` (auto-emits an event on `end()` with `durationMs` + `status`), and the `NoOp*` fallbacks.
- `packages/visualizer-vscode-ext/src/telemetry/VSCodeTelemetryProvider.ts` — implements `ITelemetry`; `sendEvent` delegates to `telemetryService.sendCommandEvent(eventName, undefined, mergedProps, measurements)`. `sendException` also emits a `${exceptionName}.context` event so properties reach App Insights — but **only when `properties` is non-empty** ([VSCodeTelemetryProvider.ts:83](../../../packages/visualizer-vscode-ext/src/telemetry/VSCodeTelemetryProvider.ts#L83)), so don't expect a `*.context` row for every exception.
- `packages/visualizer-vscode-ext/src/services/CoreExtensionService.ts` — obtains `TelemetryService` from the Core extension (`CORE_EXTENSION_ID = 'salesforce.salesforcedx-vscode-core'`, a hard `extensionDependencies` entry).

**Consequences worth knowing:**

- **No KQL, Kusto, Bicep, or dashboard files live in this repo.** The App Insights connection/key is owned by the Salesforce Core extension. Queries are run in the Azure Portal against the shared App Insights resource, not from anything checked in here.
- The **web adapter** (`visualizer-web-adapter`) accepts an optional `telemetry?: ITelemetry` but emits no telemetry of its own.
- Telemetry never throws — every provider method is wrapped in try/catch. A missing event in App Insights can mean telemetry was disabled or the Core extension wasn't active, not necessarily a code bug.

## How to query — Application Insights schema

Events land in the **`customEvents`** table. The most important quirk: **the event name is NOT in the top-level `name` column** — it's in `customDimensions['commandName']`.

| Column                               | Contains                                         | Example                                              |
| :----------------------------------- | :----------------------------------------------- | :--------------------------------------------------- |
| `customDimensions['commandName']`    | The event name                                   | `session.started`                                    |
| `customDimensions['common.extname']` | Extension identifier — **always filter on this** | `salesforcedx-metadata-visualizer-vscode`            |
| `customDimensions`                   | All string properties (JSON)                     | `{ "sessionId": "viz_...", "metadataType": "Flow" }` |
| `customMeasurements`                 | Numeric measurements (JSON)                      | `{ "sessionDurationMs": 180000 }`                    |
| `timestamp`                          | When the event was sent                          | `2026-02-26T10:30:00Z`                               |

The `common.extname` value is this package's `name` field (`packages/visualizer-vscode-ext/package.json` → `salesforcedx-metadata-visualizer-vscode`).

### The four rules every query must follow

1. **Scope to this extension:** `| where customDimensions['common.extname'] == 'salesforcedx-metadata-visualizer-vscode'`
2. **Match the event via `commandName`**, not `name`: `| where customDimensions['commandName'] == "session.started"`
3. **Bracket notation only** — `customDimensions['entryPoint']`, never `customDimensions.entryPoint`.
4. **Cast before use** — string props: `tostring(...)`; numeric measurements from `customMeasurements`: `toint(...)` / `todouble(...)`.

### Canonical query skeleton

```kql
customEvents
| where customDimensions['common.extname'] == 'salesforcedx-metadata-visualizer-vscode'
| where customDimensions['commandName'] == "<event.name>"
| where timestamp > ago(30d)
| extend someProp = tostring(customDimensions['<propName>'])
| summarize Count = count() by someProp
| order by Count desc
```

## Event catalog (quick reference)

Nine product-metrics events. Full per-event field lists, value-lookup tables, and the exact emit call-site (file:line) are in **[references/event-catalog.md](references/event-catalog.md)**.

| Event                      | When it fires                                 | Key fields                                                                                                                  |
| :------------------------- | :-------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------- |
| `command.executed`         | A visualization command succeeds              | `commandId`, `entryPoint`, `status`; measure `executionTimeMs`                                                              |
| `command.error`            | A visualization command fails                 | `commandId`, `status`; measure `executionTimeMs`                                                                            |
| `settings.snapshot`        | Once per VS Code window open (activation)     | `autoLoadVisualization`                                                                                                     |
| `settings.changed`         | User changes a visualizer setting             | `settingKey`, `newValue`                                                                                                    |
| `session.started`          | A new visualization panel is created          | `sessionId`, `fileExtension`, `metadataType`, `pluginId`, `autoLoadVisualization`                                           |
| `session.fileSwitch`       | Panel switches to a different file            | `sessionId`, `previousFileExtension`, `newFileExtension`, `previousPluginId`, `newPluginId`; measure `timeOnPreviousFileMs` |
| `session.contextPreserved` | Editor changes file but panel stays put       | `sessionId`, `reason`, `preservedPluginId`, `preservedFileExtension`, `newEditorFileExtension`                              |
| `session.ended`            | Visualization panel is closed                 | `sessionId`, `endReason`; measures `sessionDurationMs`, `filesVisualized`                                                   |
| `panel.moved`              | User drags the panel to another editor column | `sessionId`, `fromColumn`, `toColumn`, `totalEditorGroups`                                                                  |

All events in one panel's lifecycle share the same `sessionId` (format `viz_{uuid}`), so you can reconstruct a full user journey by filtering on it.

**Ready-to-use queries** — a curated set of 5 covering the main techniques (entry-point attribution, most-visualized metadata types, auto-open adoption %, session-duration buckets, single-session trace) live in **[references/query-library.md](references/query-library.md)**. Start there before writing from scratch; for events/slices not in that set, build from the skeleton above using the field lists in the event catalog.

### Deferred / not-yet-live — do not query as if live

- **Error attribution** (framework-vs-plugin breakdown) and **performance latency / time-to-first-render** are **deferred** in the product metrics spec. The generic `command.error` event exists, but detailed error categorization does not.
- The metrics doc references a `visualization.rendered` event with `totalTimeMs` / `parseTimeMs`. **The code does not emit `visualization.rendered`** — it emits `visualization` and `visualization.parse` **spans** (auto-emitted by `TelemetrySpan.end()` with `durationMs`). Before writing any render-timing query, confirm the actual event name in `packages/framework` / `VisualizationEngine.ts` rather than trusting the doc name.

## KQL best practices

**Filtering**

- Always lead with the `common.extname` filter and the `commandName` filter.
- Add the time filter early (`| where timestamp > ago(30d)`) so it prunes before heavier operators.

**Type conversions** (values arrive as dynamic JSON):

- Strings: `tostring(customDimensions['pluginId'])`
- Whole numbers: `toint(customMeasurements['filesVisualized'])`
- Fractional / large numbers: `todouble(customMeasurements['sessionDurationMs'])`

**Aggregations**

- `count()` for totals, `countif(<cond>)` for conditional counts, `dcount(...)` for distinct counts.
- `make_set(...)` to collect unique values, `startofweek(timestamp)` for weekly rollups.
- Render with `render piechart | barchart | columnchart | timechart with (title="...")`.

## How to help (workflow)

1. **Clarify the goal** — what metric, insight, or debugging question? Map it to a product question if possible.
2. **Pick the relevant event(s)** from the catalog. If the user names a metric, find which event carries the data (e.g., "session length" → `session.ended.sessionDurationMs`).
3. **Verify names against the code before writing.** Cross-check the event name and every property against [references/event-catalog.md](references/event-catalog.md) or the emit call-site. If it isn't there, stop and confirm — don't invent it.
4. **Build the query incrementally**, following the four rules and the skeleton. Reuse a [query-library](references/query-library.md) entry as the base whenever one fits.
5. **Explain each clause** — what the filter scopes, what the `extend` casts, what the `summarize` groups by.
6. **Offer variations** — different time windows, weekly trend versions, extra `by` dimensions, or a chart rendering.

## Instrumenting new telemetry

When adding telemetry in code, use the `ITelemetry` API (see `ITelemetry.ts`):

| Method                                        | Purpose                                                                                                             |
| :-------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ |
| `sendEvent(name, properties?, measurements?)` | Discrete event. `properties` → `customDimensions`, `measurements` → `customMeasurements`.                           |
| `sendException(name, error, properties?)`     | Error/exception tracking; also emits `${name}.context` with the properties **only when `properties` is non-empty**. |
| `startSpan(name, properties?)`                | Manual timing; call `span.end()` in a `finally`.                                                                    |
| `withSpan(name, fn, properties?)`             | Timed async op with automatic `end()` + error recording (preferred).                                                |
| `createChild(defaultProps)`                   | Child instance that tags every event with default properties.                                                       |

Existing emit call-sites (the pattern to follow):

- `packages/visualizer-vscode-ext/src/visualization/VSCodeVisualizationEngine.ts` — `session.started`, `session.ended`, `panel.moved`, `session.fileSwitch`.
- `packages/visualizer-vscode-ext/src/activation/registerCommands.ts` — `command.executed`, `command.error` (via `commandWrapper`), plus `entryPoint`.
- `packages/visualizer-vscode-ext/src/activation/registerListeners.ts` — `settings.changed`, `session.contextPreserved`, `command.autoload` span.
- `packages/visualizer-vscode-ext/src/extension.ts` — `settings.snapshot`, `extension.activate` span, `extension.activation_failed`.

**PII rules (mandatory — telemetry leaves the user's machine):**

- **Never send full file paths** (they contain usernames). Use `path.basename(...)` — this repo sends only `fileExtension` / plugin IDs, not paths.
- Use **low-cardinality, non-identifying** property values (plugin IDs, extensions, metadata type names, status codes). No usernames, emails, org IDs, record IDs, tokens, or free-form user text.
- Numeric metrics go in `measurements`; identifying strings do not belong anywhere in telemetry.
- The provider auto-sanitizes error **messages** (path scrubbing + 500-char truncation), but does **not** scrub arbitrary property values — that's on you.

## Anti-assumption guardrail

The user's hard requirement is that this skill contains **no assumptions**. Enforce it:

- Every event name, property, measurement, and table column you output must be traceable to [references/event-catalog.md](references/event-catalog.md), [references/query-library.md](references/query-library.md), or a source file you've read.
- If asked about something not covered (a new event, a metric with no backing event, a render-timing query), **say it isn't confirmed** and verify against the code (`grep` the emit sites) before answering.
- Do not import conventions from other extensions. In particular, the AFV extension uses a different `common.extname` (`salesforcedx-einstein-gpt`) and `task.*` / `api.*` events — **none of those apply here**. This extension's extname is `salesforcedx-metadata-visualizer-vscode`.
