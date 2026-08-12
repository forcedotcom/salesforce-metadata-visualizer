# KQL Query Library

A curated set of 5 ready-to-use KQL queries for the Metadata Visualizer extension, copied verbatim from the _Product Metrics Guide_ (the extension's telemetry doc). Each one targets a different event and a different KQL technique — use them as starting points and adjust time windows, `by` dimensions, or chart types to fit the actual question.

Every query already applies the two required filters:
`common.extname == 'salesforcedx-metadata-visualizer-vscode'` and a `commandName` match. See [../SKILL.md](../SKILL.md) for the schema and rules; see [event-catalog.md](event-catalog.md) for every event's full field list (many more events and slices exist than the five shown here).

---

## 1. Source Attribution — which UI surface drives usage

Event: `command.executed` + `entryPoint`, scoped to the `sf.metadata.viz.showVisualizer` command. Technique: filter on a nested dimension, `summarize count()`, piechart.

```kql
// Which UI surface drives the most visualization usage?
customEvents
| where customDimensions['common.extname'] == 'salesforcedx-metadata-visualizer-vscode'
| where customDimensions['commandName'] == "command.executed"
| where customDimensions['commandId'] == "sf.metadata.viz.showVisualizer"
| extend entryPoint = tostring(customDimensions['entryPoint'])
| where isnotempty(entryPoint)
| summarize Invocations = count() by entryPoint
| order by Invocations desc
| render piechart with (title="Visualization Entry Points")
```

---

## 2. File Context — most-visualized metadata types

Event: `session.started` + `metadataType`. Technique: group a string dimension into a ranked barchart.

```kql
// Most visualized metadata types
customEvents
| where customDimensions['common.extname'] == 'salesforcedx-metadata-visualizer-vscode'
| where customDimensions['commandName'] == "session.started"
| extend metadataType = tostring(customDimensions['metadataType'])
| summarize Sessions = count() by metadataType
| order by Sessions desc
| render barchart with (title="Most Visualized Metadata Types")
```

---

## 3. Auto-Open Adoption — % of users with the setting on

Event: `settings.snapshot` + `autoLoadVisualization` (one snapshot per VS Code window open). Technique: `dcount(user_Id)` for a per-user rate (not per-activation), with a `toscalar` subquery for the total. Assumes Core populates `user_Id`.

```kql
// Auto-Open adoption rate (% of users)
customEvents
| where customDimensions['common.extname'] == 'salesforcedx-metadata-visualizer-vscode'
| where customDimensions['commandName'] == "settings.snapshot"
| extend autoLoad = tostring(customDimensions['autoLoadVisualization'])
| summarize Users = dcount(user_Id) by autoLoad
| extend Percentage = round(100.0 * Users / toscalar(
    customEvents
    | where customDimensions['common.extname'] == 'salesforcedx-metadata-visualizer-vscode'
    | where customDimensions['commandName'] == "settings.snapshot"
    | summarize dcount(user_Id)
  ), 1)
| project autoLoad, Users, Percentage
```

---

## 4. Session Duration — engagement distribution

Event: `session.ended` measurement `sessionDurationMs`. Technique: cast a `customMeasurements` value with `todouble`, then bucket it with `case`. Buckets can be adjusted per product need (see [event-catalog.md](event-catalog.md)).

```kql
// Session duration distribution (bucketed)
customEvents
| where customDimensions['common.extname'] == 'salesforcedx-metadata-visualizer-vscode'
| where customDimensions['commandName'] == "session.ended"
| extend durationMs = todouble(customMeasurements['sessionDurationMs'])
| extend bucket = case(
    durationMs < 5000,   "1. Accidental (<5s)",
    durationMs < 30000,  "2. Quick glance (5-30s)",
    durationMs < 60000,  "3. Short use (30s-1m)",
    durationMs < 300000, "4. Working session (1-5m)",
    durationMs < 900000, "5. Extended session (5-15m)",
    "6. Deep work (>15m)")
| summarize Sessions = count() by bucket
| order by bucket asc
| render barchart with (title="Session Duration Distribution")
```

---

## 5. Single-Session Trace — reconstruct one user journey

Cross-event: every event in a session shares the same `sessionId` (format `viz_{uuid}`). Technique: filter on `sessionId` and order by `timestamp` to replay the full sequence. Replace the literal with a real session ID.

```kql
// Trace a single session's complete event timeline
let targetSession = "viz_ea299f23-8e65-4bee-bf08-3cd8a4efc226";  // replace with actual sessionId
customEvents
| where customDimensions['common.extname'] == 'salesforcedx-metadata-visualizer-vscode'
| where customDimensions['sessionId'] == targetSession
| project timestamp,
    EventName = tostring(customDimensions['commandName']),
    customDimensions,
    customMeasurements
| order by timestamp asc
```

---

**Need a query that isn't here?** The catalog in [event-catalog.md](event-catalog.md) lists all nine events and their fields (e.g. `settings.changed` toggle direction, `session.contextPreserved` reasons, `panel.moved` layout preference, `session.fileSwitch` timings). Build from the [canonical skeleton in SKILL.md](../SKILL.md#canonical-query-skeleton) using the same two required filters and the event's documented fields.
