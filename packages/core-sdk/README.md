# @salesforce/metadata-core-sdk

Core SDK with shared contracts and platform abstractions for visualization plugins.

## Overview

This package provides the foundational contracts used by visualization plugins. It contains:

- ✅ Plugin contracts (`IVisualizationPlugin`, `IMetadataParser`)
- ✅ Platform abstractions (`IPlatformContext`, `IFileSystem`, `ILogger`)
- ✅ Shared types (`MetadataPluginInfo`, `ValidationResult`, `PluginContext`)
- ✅ React utilities (`HtmlVizGenerator` for React-based visualizations)
- ✅ Common utilities (`SalesforceXMLParser`, `Logger`)
- ✅ Constants (`PLUGINS_DIR`, `PLUGINS_DIST_DIR`, `REACT_UI_DIR_NAME`)
- ✅ Error handling (`ErrorBuilder`, `setupErrorHandlers`, `ErrorBoundary`)

**Note**: Rendering is handled automatically by the framework. See [Error Handling Guide](../../docs/ERROR_HANDLING.md) for plugin developers. Instead, the framework auto-detects React builds by checking for `ui/` directory in plugin builds.

## Installation

```bash
npm install @salesforce/metadata-core-sdk
```

## Usage

### Plugin Contracts

```typescript
import {
  IVisualizationPlugin,
  MetadataPluginInfo,
  IMetadataParser,
  IPlatformContext,
} from '@salesforce/metadata-core-sdk';

export class MyVisualizer implements IVisualizationPlugin<MyData> {
  // 1. Cache metadata for efficiency (return same instance)
  private readonly pluginMetadata: MetadataPluginInfo = {
    id: 'myplugin', // Must match folder name!
    name: 'My Visualizer',
    description: 'Visualizes my metadata type',
    author: 'My Team',
    filePatterns: ['.my-meta.xml'],
  };

  // 2. Required: Parser instance
  readonly parser: IMetadataParser<MyData>;

  constructor() {
    this.parser = new MyParser();
  }

  // 3. Required: Return metadata (mandatory hook)
  getMetadataPluginInfo(): MetadataPluginInfo {
    return this.pluginMetadata; // Return cached instance
  }

  // 4. Required: Check if plugin can handle file
  canHandle(filePath: string): boolean {
    return filePath.endsWith('.my-meta.xml');
  }

  // 5. Required: Initialize with platform context
  async initialize(context: IPlatformContext): Promise<void> {
    // Initialize parser, logger, etc.
  }

  // 6. Optional: Cleanup resources
  dispose?(): void {
    // Cleanup
  }
}
```

### Platform Abstractions

Platform abstractions are provided by **core-sdk** (not framework). Plugins receive these at runtime through the `initialize()` method:

```typescript
import { IPlatformContext, IFileSystem, ILogger } from '@salesforce/metadata-core-sdk';

interface IPlatformContext {
  readonly fileSystem: IFileSystem; // Platform-agnostic file operations
  readonly logger: ILogger; // Platform-agnostic logging
  readonly reactBuildsBasePath: string; // Base path for React builds
}
```

Platforms (like VS Code extension) implement these interfaces to provide platform-specific functionality.

### React Utilities

For plugins building React UIs, use `HtmlVizGenerator`:

```typescript
import { HtmlVizGenerator } from '@salesforce/metadata-core-sdk/react';

// Generate HTML from React build output
const html = HtmlVizGenerator.generate({
  buildDir: '/path/to/react/build',
  pluginId: 'myplugin',
  data: parsedMetadata,
  filePath: '/path/to/file.xml',
});
```

## API

### Plugin Contracts

- `IVisualizationPlugin<TData>` - Main plugin interface
- `IMetadataParser<TData>` - Parser contract

### Types

- `MetadataPluginInfo` - Plugin metadata structure (id, name, author, filePatterns)
- `PluginContext` - Context passed to renderers
- `ValidationResult` - Validation result structure
- `FileMetadata` - File metadata structure
- `Result<T>` - Result type for operations

### Platform Abstractions

- `IPlatformContext` - Core platform context interface
- `IFileSystem` - Platform-agnostic file operations
- `ILogger` - Platform-agnostic logging interface

### Utilities

- `ErrorBuilder` - Fluent API for constructing and reporting errors; `send()` posts to extension via postMessage
- `setupErrorHandlers` - Global handlers for uncaught errors and unhandled promise rejections (call at app start)
- `ErrorBoundary` - React error boundary for catching rendering errors
- `SalesforceXMLParser` - Utility class for parsing Salesforce XML files with sensible defaults
- `Logger` - Simple console-based logger utility (plugins can also use platform logger from `IPlatformContext`)
- `VizDependentPathsHelper` - Helper utilities for implementing `getVizDependentFilePaths` (finding files in sibling directories, parent files, etc.)
- `HtmlVizGenerator` - Generate HTML from React build output (exported from `@salesforce/metadata-core-sdk/react`)

### Constants

- `PLUGINS_DIR` - Directory name for plugins (`'plugins'`)
- `PLUGINS_DIST_DIR` - Build output directory name (`'dist'`)
- `REACT_UI_DIR_NAME` - React UI directory name (`'ui'`)

## Package Exports

```typescript
// Main exports
import {
  IVisualizationPlugin,
  IMetadataParser,
  MetadataPluginInfo,
  IPlatformContext,
  IFileSystem,
  ILogger,
  SalesforceXMLParser,
  Logger,
  VizDependentPathsHelper,
  ErrorBuilder,
  ErrorCategory,
  setupErrorHandlers,
  ErrorBoundary,
  PLUGINS_DIR,
  PLUGINS_DIST_DIR,
  REACT_UI_DIR_NAME,
} from '@salesforce/metadata-core-sdk';

// React utilities (separate export)
import { HtmlVizGenerator } from '@salesforce/metadata-core-sdk/react';
```

## License

BSD-3-Clause
