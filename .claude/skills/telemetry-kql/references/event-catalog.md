# Event Catalog

Full field reference for the Metadata Visualizer extension's telemetry events. Field lists come from the _Product Metrics Guide_; every event is cross-checked against its emit call-site in the code (cited as `file:line`). Access all string fields via `customDimensions['<name>']` and numeric fields via `customMeasurements['<name>']`. See [../SKILL.md](../SKILL.md) for schema rules and [query-library.md](query-library.md) for ready-made queries.

Line numbers reflect the code at the time of writing — if they drift, `grep` the event name to relocate the call-site.

## Terminology

| Term                     | Definition                                                                                                                      |
| :----------------------- | :------------------------------------------------------------------------------------------------------------------------------ |
| **Session**              | The lifecycle of a single visualization panel — from open to close. One panel = one session. Reopening starts a new session.    |
| **Session ID**           | Unique per session, formatted `viz_{uuid}` (e.g. `viz_550e8400-e29b-41d4-a716-446655440000`). All events in a session share it. |
| **File Switch**          | The panel updates to a different file within the same session (auto in Sync mode, or via "Show Visualizer").                    |
| **Context Preservation** | The editor switches files but the panel intentionally stays on the previous file (auto-open off, or new file has no plugin).    |
| **Entry Point**          | The UI surface used to open the visualizer: `contextMenu`, `editorTitle`, `commandPalette`, `externalExtension`.                |
| **Sync Mode**            | `autoLoadVisualization = true`: the panel auto-updates as the user switches files.                                              |
| **Decoupled Mode**       | `autoLoadVisualization = false`: the panel stays on the last manually visualized file.                                          |
| **Metadata Type**        | The Salesforce metadata type visualized (e.g. `Flow`, `CustomObject`), supplied by the handling plugin.                         |
| **Plugin**               | A visualization module for a metadata type, with an ID (e.g. `salesforce-flow-visualizer`) and a name (e.g. `Flow`).            |

---

## Command Events

### `command.executed`

Fires when a visualization command succeeds. Emitted by `commandWrapper` in `packages/visualizer-vscode-ext/src/activation/registerCommands.ts:182`.

| Field             | Location    | Notes                                                                   |
| :---------------- | :---------- | :---------------------------------------------------------------------- |
| `commandId`       | dimension   | e.g. `sf.metadata.viz.showVisualizer`                                   |
| `status`          | dimension   | `"success"` for this event                                              |
| `entryPoint`      | dimension   | Present for `showVisualizer` invocations (passed as a command property) |
| `executionTimeMs` | measurement | Wall-clock duration of the command                                      |

Additional `properties` passed at the call-site are spread into the dimensions.

### `command.error`

Fires when a visualization command fails. Emitted at `registerCommands.ts:188`, immediately followed by a `sendException('command.error', ...)` at `registerCommands.ts:193` (which also emits `command.error.context`).

| Field             | Location    | Notes                    |
| :---------------- | :---------- | :----------------------- |
| `commandId`       | dimension   |                          |
| `status`          | dimension   | `"error"` for this event |
| `executionTimeMs` | measurement | Duration until failure   |

### `entryPoint` values

From `inferVisualizationTrigger` (`registerCommands.ts:19`) and the editor-title command (`registerCommands.ts:73`):

| `entryPoint`        | UI surface                          | How it's triggered                                                |
| :------------------ | :---------------------------------- | :---------------------------------------------------------------- |
| `editorTitle`       | Editor tab header button            | Dedicated `sf.metadata.viz.showVisualizerFromEditorTitle` command |
| `contextMenu`       | Right-click menu                    | Command invoked with a `vscode.Uri`                               |
| `commandPalette`    | Command Palette / hotkey            | Command invoked with no argument                                  |
| `externalExtension` | Another extension (e.g. Agentforce) | Command invoked with a string path                                |

---

## Settings Events

### `settings.snapshot`

Fires once per VS Code window open (extension activation). Emitted at `packages/visualizer-vscode-ext/src/extension.ts:226`.

| Field                   | Location  | Notes                                                                    |
| :---------------------- | :-------- | :----------------------------------------------------------------------- |
| `autoLoadVisualization` | dimension | `"true"` / `"false"` — stringified boolean, the periodic config snapshot |

### `settings.changed`

Fires when the user changes a tracked visualizer setting. Emitted at `packages/visualizer-vscode-ext/src/activation/registerListeners.ts:165`.

| Field        | Location  | Notes                                                   |
| :----------- | :-------- | :------------------------------------------------------ |
| `settingKey` | dimension | The setting that changed (e.g. `autoLoadVisualization`) |
| `newValue`   | dimension | Stringified new value                                   |

For the auto-open toggle: `newValue == "true"` → switched to Sync mode; `"false"` → switched to Decoupled mode.

---

## Session Events

### `session.started`

Fires when a new visualization panel is created. Emitted at `packages/visualizer-vscode-ext/src/visualization/VSCodeVisualizationEngine.ts:735`.

| Field                   | Location  | Notes                                                  |
| :---------------------- | :-------- | :----------------------------------------------------- |
| `sessionId`             | dimension | `viz_{uuid}`                                           |
| `fileExtension`         | dimension | e.g. `.flow-meta.xml`                                  |
| `metadataType`          | dimension | e.g. `Flow`, `CustomObject` — from the handling plugin |
| `pluginId`              | dimension | e.g. `salesforce-flow-visualizer`                      |
| `autoLoadVisualization` | dimension | Stringified boolean (session's mode at start)          |

### `session.fileSwitch`

Fires when the panel switches to a different file within the session. Emitted at `VSCodeVisualizationEngine.ts:810`.

| Field                   | Location    | Notes                                             |
| :---------------------- | :---------- | :------------------------------------------------ |
| `sessionId`             | dimension   |                                                   |
| `previousFileExtension` | dimension   |                                                   |
| `newFileExtension`      | dimension   |                                                   |
| `previousPluginId`      | dimension   |                                                   |
| `newPluginId`           | dimension   |                                                   |
| `timeOnPreviousFileMs`  | measurement | Time spent on the previous file before the switch |

### `session.contextPreserved`

Fires when the editor changes file but the panel stays on the previous file. Emitted at `registerListeners.ts:221`.

| Field                    | Location  | Notes                                               |
| :----------------------- | :-------- | :-------------------------------------------------- |
| `sessionId`              | dimension |                                                     |
| `reason`                 | dimension | `autoloadDisabled` or `fileNotVisualizable`         |
| `preservedPluginId`      | dimension | Plugin showing the preserved visualization          |
| `preservedFileExtension` | dimension | Extension of the visualization that stayed          |
| `newEditorFileExtension` | dimension | Extension the user navigated to (`unknown` if none) |

`reason` values:

| `reason`              | Meaning                                                                                                    |
| :-------------------- | :--------------------------------------------------------------------------------------------------------- |
| `autoloadDisabled`    | Decoupled mode (auto-open off) — the viz intentionally stays (the "Persisted View").                       |
| `fileNotVisualizable` | The user opened a file no plugin handles (e.g. `.md`, `.json`, `.cls`); nothing to show, so the viz stays. |

### `session.ended`

Fires when the visualization panel is closed. Emitted at `VSCodeVisualizationEngine.ts:752`.

| Field               | Location    | Notes                                         |
| :------------------ | :---------- | :-------------------------------------------- |
| `sessionId`         | dimension   |                                               |
| `endReason`         | dimension   | `panelClosed` or `extensionDeactivated`       |
| `sessionDurationMs` | measurement | Total open-to-close time                      |
| `filesVisualized`   | measurement | Count of distinct files viewed in the session |

Session-duration buckets (from the Guide; adjust per product need):

| Bucket           | Duration | Interpretation                                    |
| :--------------- | :------- | :------------------------------------------------ |
| Accidental       | < 5s     | Opened and immediately closed — likely a misclick |
| Quick glance     | 5–30s    | Checked something briefly                         |
| Short use        | 30s–1m   | Referenced the viz for a quick task               |
| Working session  | 1–5m     | Actively working with the visualization           |
| Extended session | 5–15m    | Sustained engagement — deep review or debugging   |
| Deep work        | > 15m    | The visualizer is a core part of the workflow     |

---

## Panel Events

### `panel.moved`

Fires when the user drags the panel to a different editor column. Emitted at `VSCodeVisualizationEngine.ts:786` (fires at most once per session — guarded by `panelMoveTracked`).

| Field               | Location  | Notes                                                         |
| :------------------ | :-------- | :------------------------------------------------------------ |
| `sessionId`         | dimension | `unknown` if no active session                                |
| `fromColumn`        | dimension | Column number before the drag (stringified)                   |
| `toColumn`          | dimension | Column number after the drag (stringified)                    |
| `totalEditorGroups` | dimension | Count of non-empty editor groups after the move (stringified) |

Layout interpretation (from the Guide):

| `toColumn` | `totalEditorGroups` | Interpretation                                                               |
| :--------- | :------------------ | :--------------------------------------------------------------------------- |
| `1`        | `1`                 | Collapsed to a single-pane full-tab experience — viz is a tab alongside code |
| `1`        | `2+`                | Moved viz to the primary pane but kept a split layout                        |
| `2+`       | `2+`                | Rearranged columns but kept viz in a secondary pane                          |

---

## Related spans & exceptions (not in the product-metrics set)

These are emitted by the framework/extension but are **not** part of the nine product-metrics events above. Spans auto-emit an event named after the span when `TelemetrySpan.end()` runs, carrying a `durationMs` measurement and a `status`. Confirm exact names/fields against the code before querying.

| Name                                               | Kind       | Emitted at                                    |
| :------------------------------------------------- | :--------- | :-------------------------------------------- |
| `extension.activate`                               | span       | `extension.ts:72`                             |
| `extension.activation_failed`                      | exception  | `extension.ts:183`                            |
| `command.autoload`                                 | span       | `registerListeners.ts:87`                     |
| `visualization`, `visualization.parse`             | spans      | `packages/framework` `VisualizationEngine.ts` |
| `visualization.error`                              | exception  | `VisualizationEngine.ts`                      |
| `plugins.load`, `plugin.load`, `plugin.initialize` | spans      | `packages/framework` `PluginManager.ts`       |
| `plugin.load_error`, `plugins.load_fatal`          | exceptions | `PluginManager.ts`                            |
| `webview.messageHandler.error`                     | exception  | `WebviewHost.ts`                              |

> **Deferred metrics.** Requirement 4.1 (framework-vs-plugin error attribution) and 4.2 (performance latency / time-to-first-render) are not implemented. The Guide mentions a `visualization.rendered` event with `totalTimeMs`/`parseTimeMs`, but **the code does not emit that event** — it emits the `visualization` / `visualization.parse` spans listed above. Verify in code before writing any render-timing query.
