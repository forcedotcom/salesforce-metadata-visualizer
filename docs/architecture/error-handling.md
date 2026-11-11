---
sidebar_position: 4
title: Error Handling
---

# Error Handling

The visualizer never throws across the framework boundary. Errors are modeled as
structured `PluginError` objects, built with a fluent builder, and dispatched
through a pure event bus that supports per-request isolation.

## `PluginError` and categories

Every error is a plain data object (`core-sdk`,
`src/sdk/contracts/types/PluginError.ts`):

```typescript
interface PluginError {
  category: ErrorCategory;
  message: string;
  stackTrace?: string;
  context?: Record<string, unknown>;
  pluginId?: string;
  filePath?: string;
}

enum ErrorCategory {
  Parsing = 'Parsing',
  Validation = 'Validation',
  Network = 'Network',
  Dependency = 'Dependency',
  Rendering = 'Rendering',
  Timeout = 'Timeout',
  Permission = 'Permission',
  Configuration = 'Configuration',
  Runtime = 'Runtime',
}
```

## `ErrorBuilder`

A fluent builder (`core-sdk`) for constructing a `PluginError`:

```typescript
const error = new ErrorBuilder()
  .category(ErrorCategory.Parsing)
  .message('Could not parse the object metadata')
  .build();
```

Chainable setters cover category, message, and the optional fields
(`context`, `pluginId`, `filePath`, `stackTrace`).

## `ErrorManager` — a pure event bus

The `ErrorManager` (framework, `src/core/ErrorManager.ts`) is a **pure event
bus**: it dispatches errors to subscribed listeners and does **not** store them.
It supports multiple subscribers (a `Set` of listeners).

```typescript
errorManager.reportError(error, invocationId?);            // dispatch
const unsubscribe = errorManager.onErrorReported(cb, opts); // subscribe → unsubscribe fn
errorManager.dispose();                                     // remove all listeners
```

- **`onErrorReported(callback, options?)`** accepts an optional
  `{ invocationId }` filter and returns an unsubscribe function.
- A **filtered** listener fires only for `reportError` calls carrying the same
  `invocationId`.
- An **unfiltered** listener (no options) fires for **every** error.

## Per-invocation isolation

`VisualizationEngine.visualize<T>(filePath, invocationId?)` threads the optional
`invocationId` through every internal `reportError` call. This lets a host with
concurrent callers register a filtered listener and capture only its own errors.

```mermaid
flowchart TD
  subgraph VSCode["VS Code — single tenant"]
    V1["visualize(filePath)"] --> RE1["reportError(err)"]
    L1["unfiltered listener<br/>(registered at startup)"]
    RE1 --> L1
  end
  subgraph Web["Web adapter — concurrent requests"]
    R1["request A<br/>visualize(path, idA)"] --> REA["reportError(err, idA)"]
    R2["request B<br/>visualize(path, idB)"] --> REB["reportError(err, idB)"]
    LA["listener {invocationId: idA}"]
    LB["listener {invocationId: idB}"]
    REA --> LA
    REB --> LB
    REA -. dropped .-x LB
    REB -. dropped .-x LA
  end
```

- **VS Code** is single-tenant: it calls `visualize(filePath)` with no ID and
  registers one unfiltered listener at startup, so it receives every error.
- **The web adapter** generates a `crypto.randomUUID()` per `getParsedMetadata`
  call, registers a filtered listener, and passes the ID into `visualize`.
  Concurrent HTTP requests are fully isolated — an error from one request never
  bleeds into another. The listener is torn down in a `finally` block.

:::warning Ownership
The framework **owns** its `ErrorManager` instance — `framework.dispose()`
disposes it. Platform adapters should not call `getErrorManager().dispose()`
directly. The web engine's `dispose()` calls `framework.dispose()` for you.
:::

## `visualize` never throws

`VisualizationEngine.visualize` returns `VisualizationResult<T> | null` — it
returns `null` on failure and reports the error through the `ErrorManager` rather
than throwing. Callers check for `null` and read the captured error from their
listener. This is what lets the web adapter present an error-first API with no
`try/catch` at the call site.

Next: **[Visualization Modes](visualization-modes.md)**.
