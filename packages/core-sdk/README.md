# @salesforce/metadata-core-sdk

Core SDK with shared contracts and platform abstractions for visualization plugins.

## Overview

This package provides the foundational contracts used by visualization plugins. It contains:

- ✅ Plugin contracts (visualization only)
- ✅ Shared types for plugin contracts
- ✅ Common utilities (XML parsing, logging)
- ❌ No base classes (plugins implement interfaces directly)
- ❌ No preview contracts (visualization only)
- ❌ No platform abstractions (provided by framework package)

## Installation

```bash
npm install @salesforce/metadata-core-sdk
```

## Usage

### Plugin Contracts

```typescript
import {
  IVisualizationPlugin,
  IMetadataParser,
  IMetadataRenderer,
} from '@salesforce/metadata-core-sdk';

export class MyVisualizer implements IVisualizationPlugin<MyData> {
  readonly metadata = {
    id: 'my.visualizer',
    name: 'My Visualizer',
    version: '1.0.0',
    author: 'My Team',
    filePatterns: ['**/*.my-meta.xml'],
  };

  parser: IMetadataParser<MyData>;
  readonly renderer: IMetadataRenderer<MyData>;

  canHandle(filePath: string): boolean {
    return filePath.endsWith('.my-meta.xml');
  }

  async initialize(context: IPlatformContext): Promise<void> {
    // Initialize parser and renderer
  }
}
```

### Platform Abstractions

Platform abstractions (`IPlatformContext`, `ILogger`, `IFileSystem`, `IConfigStore`) are provided by the framework package (`@salesforce/metadata-visualizer-core`), not the core-sdk. Plugins receive these at runtime through the `initialize()` method.

## API

### Plugin Contracts

- `IVisualizationPlugin<TData>` - Main plugin interface
- `IMetadataParser<TData>` - Parser contract
- `IMetadataRenderer<TData>` - Renderer contract (hybrid approach)
- `IVersionedParser<TData>` - Optional versioned parser interface

### Types

- `PluginMetadata` - Plugin metadata structure
- `PluginContext` - Context passed to renderers
- `ValidationResult` - Validation result structure
- `ExternalDependencies` - External dependency metadata
- `WebviewMessage` - Webview message type
- `VisualizerAction` - Visualizer action configuration

### Utilities

- `SalesforceXMLParser` - Utility class for parsing Salesforce XML files with sensible defaults
- `Logger` - Simple console-based logger utility (plugins can also use platform logger from `IPlatformContext`)

## License

BSD-3-Clause
