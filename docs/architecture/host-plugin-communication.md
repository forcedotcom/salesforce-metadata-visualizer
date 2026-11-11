---
sidebar_position: 3
title: Host ↔ Plugin Communication
---

# Host ↔ Plugin Communication

Plugin React UIs run in an isolated frame (a VS Code webview iframe, or a browser
iframe in a web host). They don't get their data injected into global scope —
they **request it over `postMessage`**. This page documents that protocol, its
trust model, and the utilities plugins use.

The contract lives in `core-sdk`:
`src/sdk/webviewMessageTypes.ts` (message types) and
`src/sdk/utils/HostCommunicationUtils.ts` (the client helpers).

## Why message passing

Injecting parsed metadata into a global variable couples the plugin to the host's
loading order and widens the attack surface. Message passing instead lets the
host stay in control of _what_ data a frame receives and _when_, and lets plugins
subscribe to live updates. It also works identically across VS Code and web hosts
— only the transport bridge differs.

## Message types

`WebviewMessageType` is a `const` object (not a TypeScript `enum`). The full set:

| Type                   | Direction     | Purpose                                                                                        |
| ---------------------- | ------------- | ---------------------------------------------------------------------------------------------- |
| `REQUEST_PLUGIN_DATA`  | plugin → host | Ask the host for parsed metadata.                                                              |
| `PLUGIN_DATA_RESPONSE` | host → plugin | Reply with parsed data. Payload: `PluginDataResponse<T>`.                                      |
| `PLUGIN_DATA_UPDATE`   | host → plugin | Push updated data to an already-loaded frame (live updates). Payload: `PluginDataResponse<T>`. |
| `PLUGIN_ERROR`         | plugin → host | Report an error to the host.                                                                   |
| `RETRY_VISUALIZATION`  | plugin → host | User asked to re-visualize after an error.                                                     |
| `COPY_STACK_TRACE`     | plugin → host | Copy a stack trace to the clipboard.                                                           |
| `OPEN_SETTINGS`        | plugin → host | Open the extension settings (value: `'openSettings'`).                                         |

A message is `{ type, payload? }`. The data payload shape is shared between the
initial response and live updates:

```typescript
interface PluginDataResponse<T = unknown> {
  data: T;
  context: { filePath: string; fileName: string };
  fileId: string;
}
```

`PluginDataResponse<T>` is generic, so plugin code can opt into typing its data:
`PluginDataResponse<MySchemaData>`. Default-typed callers keep working unchanged.

## The data-request flow

```mermaid
sequenceDiagram
  participant Host as Host (VS Code engine / web adapter)
  participant Frame as Plugin iframe
  participant App as Plugin React app

  Note over Host,Frame: Host injects the bootstrap bridge before plugin code loads
  Host->>Frame: load UI shell (bootstrap defines window.__ExtensionHostPostMessage)
  App->>Host: REQUEST_PLUGIN_DATA
  Host->>Host: parse metadata (getParsedMetadata / visualize)
  Host-->>App: PLUGIN_DATA_RESPONSE { data, context, fileId }
  App->>App: render diagram
  Note over Host,App: later — file changes on disk
  Host-->>App: PLUGIN_DATA_UPDATE { data, context, fileId }
  App->>App: re-render with latest data
```

In VS Code, the host is `VSCodeVisualizationEngine`, which responds to
`REQUEST_PLUGIN_DATA` with a `PLUGIN_DATA_RESPONSE` whose `fileId` is
`` `${filePath}_${Date.now()}` ``. In a web host, the loaded iframe requests its
data and the host serves it from `getParsedMetadata` (see [Web SDK](web-sdk.md)).

## The bootstrap bridge

Before any plugin code runs, the host injects a small bootstrap script that
defines `window.__ExtensionHostPostMessage`. In VS Code this wraps the webview's
`acquireVsCodeApi().postMessage`; in the web adapter's browser bootstrap it's a
non-writable function that calls `window.parent.postMessage(msg, '*')` and
verifies it's actually running inside a frame.

## Client utilities (`HostCommunicationUtils`)

Plugins never call `postMessage` directly — they use these helpers from
`@salesforce/metadata-core-sdk/utils/HostCommunicationUtils`:

- **`sendToHost(message): boolean`** — tries `window.__ExtensionHostPostMessage`
  first, falls back to `window.parent.postMessage(msg, origin || '*')`. Returns
  whether a channel was found.
- **`getPluginData(timeoutMs = 5000): Promise<PluginDataResponse | null>`** —
  sends `REQUEST_PLUGIN_DATA` and awaits the response. Has a **single-flight
  guard** (at most one in-flight request). Hard-fails to `null` if the bridge is
  missing — it does **not** fall back to `window.parent` for data requests.
- **`onDataUpdate(callback): () => void`** — subscribes to `PLUGIN_DATA_UPDATE`
  messages; returns an unsubscribe function.

## Trust model

Both `getPluginData` and `onDataUpdate` gate incoming messages through
`isTrustedHostMessage`, which accepts a message only when its `event.source` is:

- `null` — native bridges (VS Code), **or**
- `window.parent` — the embedding iframe host, **or**
- a top-level `WindowProxy` whose `constructor.name === 'Window'` — VS Code's
  cross-realm window.

Messages from sibling iframes, popups, or same-window self-posts are **dropped**.
This guards against a forged `PLUGIN_DATA_UPDATE` from another frame on the page.

Next: **[Error Handling](error-handling.md)**.
