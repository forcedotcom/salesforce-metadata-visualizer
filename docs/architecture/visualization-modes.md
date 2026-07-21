---
sidebar_position: 5
title: Visualization Modes
---

# Visualization Modes

In VS Code the extension can present a visualization in two ways. The mode is
resolved by `VisualizationModeResolver` and defaults to **Pro Code**.

```typescript
enum VisualizationMode {
  PRO_CODE = 'proCode',
  EASY_MODE = 'easyMode',
}
```

The mode is read from the `salesforce.metadataVisualizer.mode` setting (default
`proCode`). The `VisualizerModeFactory` holds a static registry mapping each mode
to its implementation.

## Pro Code mode (active, default)

Opens the metadata file as a normal **text editor** and shows the visualization
in a **side panel** next to it. You keep editing the XML; the diagram updates
alongside. This is the mode the team ships and uses.

```mermaid
flowchart LR
  F["metadata file"] --> TE["text editor<br/>(left)"]
  F --> WV["visualization panel<br/>(right, WebviewHost)"]
```

## Easy mode (exists, not currently used)

Opens the metadata file **directly as a visualization** in a custom editor panel
— no side-by-side text editor. It's implemented (`VisualizationModeResolver`
implements `CustomTextEditorProvider`, view type `sf.metadata.viz.metadataEditor`)
but is not the active mode today.

## The `WebviewHost`

Both modes render through `WebviewHost`
(`packages/visualizer-vscode-ext/src/visualization/webview/`), a **singleton** per
visualization (view type `salesforceVisualizer`). It owns the webview panel and a
template system for the states a visualization can be in:

| Template                 | Shown when                                                                     |
| ------------------------ | ------------------------------------------------------------------------------ |
| `LoadingTemplate`        | Visualization is being prepared.                                               |
| `ErrorTemplate`          | Parsing or rendering failed (offers retry / copy-stack-trace / open-settings). |
| `UnsavedChangesTemplate` | The file has unsaved edits.                                                    |
| `UnsupportedTemplate`    | The file type has no matching plugin.                                          |
| `HeaderBarTemplate`      | The header bar shown above every visualization.                                |

Supporting pieces: `BaseTemplate`, `IconLibrary`, `IllustrationLibrary`.

The plugin's actual React UI is loaded via `reactBuildsBasePath` (from
`IPlatformContext`) once the shell is mounted, and it fetches its data over the
[postMessage protocol](host-plugin-communication.md).

## Message handling

`VSCodeVisualizationEngine` handles messages coming back from the webview:

- `REQUEST_PLUGIN_DATA` → responds with `PLUGIN_DATA_RESPONSE`
  (`{ data, context: { filePath, fileName }, fileId }`)
- `PLUGIN_ERROR` → reports through the `ErrorManager`
- `RETRY_VISUALIZATION` → re-runs the visualization
- `COPY_STACK_TRACE` → copies the trace to the clipboard
- `OPEN_SETTINGS` → opens the extension settings

Next: **[Web SDK](web-sdk.md)**.
