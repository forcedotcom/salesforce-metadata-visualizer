# Salesforce Metadata Visualizer Framework

Platform-agnostic framework for visualizing Salesforce metadata with an extensible plugin system.

## 🎯 Features

- **Platform-Agnostic**: Works in VS Code, CLI, browser, and other environments
- **Plugin-Based**: Extensible architecture for custom visualizations
- **Type-Safe**: Full TypeScript support with comprehensive type definitions
- **SDK Included**: Easy-to-use SDK for building custom visualizers
- **Multiple Adapters**: VS Code, Node.js, and browser adapters included

## 📦 Installation

```bash
npm install salesforce-metadata-visualizer
```

## 🚀 Quick Start

### Using with VS Code

```typescript
import { PluginManager, VisualizationEngine, VSCodeAdapter } from 'salesforce-metadata-visualizer';
import * as vscode from 'vscode';

// Initialize with VS Code adapter
const adapter = new VSCodeAdapter(context);
const pluginManager = new PluginManager(adapter);
const engine = new VisualizationEngine(pluginManager, adapter);

// Register plugins
await pluginManager.discoverAndRegister();

// Visualize metadata
await engine.visualize(uri);
```

### Using with Node.js (CLI)

```typescript
import { PluginManager, VisualizationEngine, NodeAdapter } from 'salesforce-metadata-visualizer';

// Initialize with Node adapter
const adapter = new NodeAdapter();
const pluginManager = new PluginManager(adapter);
const engine = new VisualizationEngine(pluginManager, adapter);

// Register plugins
await pluginManager.registerPlugin(myPlugin);

// Generate visualization
const html = await engine.generateVisualization('./path/to/metadata.xml');
console.log(html);
```

## 🔌 Creating Custom Plugins

```typescript
import {
  BaseVisualizer,
  IMetadataParser,
  IMetadataRenderer,
} from 'salesforce-metadata-visualizer/sdk';

class MyCustomVisualizer extends BaseVisualizer {
  get id(): string {
    return 'my-custom-visualizer';
  }
  get name(): string {
    return 'My Custom Visualizer';
  }
  get supportedMetadataTypes(): string[] {
    return ['CustomObject'];
  }

  createParser(): IMetadataParser {
    return new MyCustomParser();
  }

  createRenderer(): IMetadataRenderer {
    return new MyCustomRenderer();
  }
}
```

## 📚 API Documentation

### Core Classes

- `PluginManager`: Manages plugin registration and discovery
- `VisualizationEngine`: Core visualization engine
- `PreviewManager`: Manages preview panels (VS Code)
- `WebviewHost`: Manages webview lifecycle (VS Code)

### SDK Classes

- `BaseVisualizer`: Base class for custom visualizers
- `BaseParser`: Base class for metadata parsers
- `BaseRenderer`: Base class for HTML renderers
- `IMetadataVisualizer`: Core plugin interface
- `IMetadataParser`: Parser interface
- `IMetadataRenderer`: Renderer interface

### Adapters

- `VSCodeAdapter`: VS Code platform adapter
- `NodeAdapter`: Node.js/CLI adapter
- `BrowserAdapter`: Browser adapter

### Utilities

- `xmlParser`: XML parsing utilities
- `htmlBuilder`: HTML generation utilities
- `logger`: Logging utilities

## 🏗️ Architecture

```
┌─────────────────────────────────┐
│   Platform Layer (Adapters)     │
│  (VS Code, Node, Browser)       │
└──────────────┬──────────────────┘
               │
┌──────────────▼──────────────────┐
│     Core Framework              │
│  (Engine, PluginManager)        │
└──────────────┬──────────────────┘
               │
┌──────────────▼──────────────────┐
│     Plugin System (SDK)         │
│  (Visualizers, Parsers)         │
└─────────────────────────────────┘
```

## 🔧 Configuration

The framework is highly configurable through adapters:

```typescript
const adapter = new VSCodeAdapter(context, {
  theme: 'dark',
  enableLogging: true,
  pluginDiscoveryPath: './plugins',
});
```

## 📄 License

MIT

## 🤝 Contributing

See [CONTRIBUTING.md](../../CONTRIBUTING.md) for details.

## 🔗 Links

- [VS Code Extension](../vscode-extension)
- [Plugin Repository](https://github.com/salesforce/salesforce-metadata-visualizer-plugins)
- [Documentation](../../docs)
