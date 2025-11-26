# Salesforce Metadata Visualizer Framework

> 🎯 Platform-agnostic framework for visualizing Salesforce metadata with an extensible plugin system

[![Node](https://img.shields.io/badge/Node.js-18+-green)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue)](https://www.typescriptlang.org/)

## 📖 Overview

The Salesforce Metadata Visualizer Framework is a **platform-agnostic** TypeScript library for building metadata visualization tools. It provides a plugin-based architecture that works across VS Code, CLI tools, web applications, and other environments.

## ✨ Features

- 🌍 **Platform-Agnostic** - Works in VS Code, Node.js, browsers, and more
- 🔌 **Plugin-Based Architecture** - Extensible system for custom visualizers
- 📦 **Modular Design** - Clean separation of concerns (parse → render → display)
- 🎨 **Adapter Pattern** - Easy integration with different platforms
- 🔒 **Type-Safe** - Full TypeScript support with comprehensive type definitions
- 🧩 **SDK Included** - Easy-to-use base classes for building plugins
- ⚡ **Lightweight** - Minimal dependencies, focused API

## 📦 Installation

```bash
npm install salesforce-metadata-visualizer
```

## 🚀 Quick Start

### Basic Usage with VS Code

```typescript
import {
  PluginManager,
  VisualizationEngine,
  createVSCodeContext,
} from 'salesforce-metadata-visualizer';
import * as vscode from 'vscode';

// Initialize framework with VS Code context
const context = createVSCodeContext(extensionContext);
const pluginManager = new PluginManager(context);
const engine = new VisualizationEngine(pluginManager, context);

// Register plugins
await pluginManager.discoverAndRegister();

// Visualize a metadata file
const uri = vscode.Uri.file('/path/to/Account.object-meta.xml');
await engine.visualize(uri);
```

### Using with Node.js

```typescript
import {
  PluginManager,
  VisualizationEngine,
  VisualizerInitializer,
} from 'salesforce-metadata-visualizer';
import fs from 'fs';

// Initialize for Node.js environment
const initializer = new VisualizerInitializer({
  platform: 'node',
  logger: console,
  fileSystem: fs,
});

const { pluginManager, engine } = await initializer.initialize();

// Visualize metadata
const content = fs.readFileSync('Account.object-meta.xml', 'utf-8');
const result = await engine.visualizeContent(content, 'object');
console.log(result.html);
```

## 🏗️ Architecture

The framework follows a layered architecture:

```
┌─────────────────────────────────────────┐
│   Platform Layer (Adapters)            │
│   - VS Code, Node.js, Browser          │
│   - IFileSystem, ILogger              │
└──────────────────┬──────────────────────┘
                   │
┌──────────────────▼──────────────────────┐
│   Core Framework                        │
│   - VisualizationEngine                 │
│   - PluginManager                       │
│   - PreviewManager (VS Code)            │
└──────────────────┬──────────────────────┘
                   │
┌──────────────────▼──────────────────────┐
│   Plugin System (SDK)                   │
│   - IMetadataVisualizer                 │
│   - IMetadataParser                     │
│   - IMetadataRenderer                   │
│   - Base Classes                        │
└─────────────────────────────────────────┘
```

### Data Flow

```
1. Input: Metadata File
   ↓
2. Parser: Extract structured data
   ↓
3. Renderer: Generate HTML visualization
   ↓
4. UI Renderer: Display in platform (webview, browser, etc.)
```

## 📚 Core API

### VisualizationEngine

Main entry point for visualizing metadata.

```typescript
class VisualizationEngine {
  constructor(pluginManager: PluginManager, context: IPlatformContext);

  // Visualize a file by URI
  async visualize(uri: Uri): Promise<void>;

  // Visualize content directly
  async visualizeContent(content: string, metadataType: string): Promise<VisualizationResult>;

  // Get supported metadata types
  getSupportedTypes(): string[];
}
```

### PluginManager

Manages plugin registration and lifecycle.

```typescript
class PluginManager {
  constructor(context: IPlatformContext);

  // Auto-discover and register plugins
  async discoverAndRegister(): Promise<void>;

  // Manually register a plugin
  register(plugin: IMetadataVisualizer): void;

  // Get plugin for metadata type
  getVisualizer(metadataType: string): IMetadataVisualizer | undefined;

  // List all registered plugins
  listPlugins(): PluginInfo[];
}
```

### Platform Context

Provides platform-specific implementations.

```typescript
interface IPlatformContext {
  fileSystem: IFileSystem; // File operations
  logger: ILogger; // Logging
  configStore: IConfigStore; // Configuration
  // UI rendering handled directly by platform layer (not abstracted)
  platform: Platform; // 'vscode' | 'node' | 'browser'
}
```

## 🧩 Building Plugins

### Plugin Structure

Every plugin implements `IMetadataVisualizer`:

```typescript
interface IMetadataVisualizer {
  id: string; // Unique identifier
  displayName: string; // Human-readable name
  supportedTypes: string[]; // Metadata types (e.g., ['object'])
  version: string; // Plugin version

  // Lifecycle
  initialize(context: VisualizationContext): Promise<void>;
  canHandle(metadataType: string): boolean;
  visualize(context: VisualizationContext): Promise<VisualizationResult>;
  dispose(): Promise<void>;
}
```

### Example: Custom Object Visualizer

```typescript
import { BaseVisualizer, BaseParser, BaseRenderer } from 'salesforce-metadata-visualizer/sdk';

// 1. Parser: Extract data from XML
class ObjectParser extends BaseParser<ObjectMetadata> {
  async parse(content: string): Promise<ObjectMetadata> {
    const xml = await this.parseXml(content);
    return {
      name: xml.CustomObject.fullName,
      fields: xml.CustomObject.fields || [],
      relationships: this.extractRelationships(xml),
    };
  }
}

// 2. Renderer: Generate HTML
class ObjectRenderer extends BaseRenderer<ObjectMetadata> {
  async render(data: ObjectMetadata): Promise<string> {
    return this.html`
      <div class="object-diagram">
        <h1>${data.name}</h1>
        <div class="fields">
          ${data.fields.map((f) => this.renderField(f))}
        </div>
      </div>
    `;
  }
}

// 3. Visualizer: Combine parser + renderer
class ObjectVisualizer extends BaseVisualizer<ObjectMetadata> {
  id = 'object-visualizer';
  displayName = 'Object Visualizer';
  supportedTypes = ['object'];

  constructor() {
    super(new ObjectParser(), new ObjectRenderer());
  }
}

// 4. Export plugin
export default new ObjectVisualizer();
```

### Base Classes

The SDK provides base classes to simplify plugin development:

**BaseVisualizer**

- Combines parser and renderer
- Handles lifecycle management
- Provides error handling

**BaseParser**

- XML parsing utilities
- Validation helpers
- Caching support

**BaseRenderer**

- HTML template utilities
- CSS injection
- Script injection

## 🔧 Configuration

### Plugin Discovery

By default, plugins are discovered from:

- `node_modules/*/dist` (npm packages with `salesforce-metadata-visualizer-plugin` keyword)
- Custom paths via configuration

```typescript
const pluginManager = new PluginManager(context, {
  pluginPaths: ['./custom-plugins', '../my-visualizers'],
  autoDiscover: true,
});
```

### Visualization Modes

The framework supports different visualization modes:

```typescript
enum VisualizationMode {
  EASY = 'easyMode', // Full-screen custom editors
  PRO = 'proCode', // Text editor + side panel
}

// Configure via context
const context = createVSCodeContext(extensionContext, {
  mode: VisualizationMode.PRO,
});
```

## 🎨 Adapters

### VS Code Adapter

```typescript
import { createVSCodeContext } from 'salesforce-metadata-visualizer/adapters';

const context = createVSCodeContext(extensionContext, {
  mode: 'proCode',
  enableLogging: true,
});
```

### Node.js Adapter

```typescript
import { VisualizerInitializer } from 'salesforce-metadata-visualizer';

const initializer = new VisualizerInitializer({
  platform: 'node',
  logger: console,
  fileSystem: fs,
});
```

### Browser Adapter

```typescript
import { BrowserAdapter } from 'salesforce-metadata-visualizer/adapters';

const context = new BrowserAdapter({
  logger: console,
  fileSystem: new VirtualFileSystem(),
});
```

## 🧪 Testing

```bash
# Run unit tests
npm test

# Run with coverage
npm run test:coverage

# Watch mode
npm run test:watch
```

### Testing Plugins

```typescript
import { ObjectVisualizer } from './ObjectVisualizer';
import { createMockContext } from 'salesforce-metadata-visualizer/testing';

describe('ObjectVisualizer', () => {
  it('should visualize object metadata', async () => {
    const visualizer = new ObjectVisualizer();
    const context = createMockContext();

    await visualizer.initialize(context);

    const result = await visualizer.visualize({
      content: '<CustomObject>...</CustomObject>',
      metadataType: 'object',
    });

    expect(result.html).toContain('object-diagram');
  });
});
```

## 📝 TypeScript Types

The framework is fully typed. Import types as needed:

```typescript
import type {
  IMetadataVisualizer,
  IMetadataParser,
  IMetadataRenderer,
  VisualizationContext,
  VisualizationResult,
  PluginInfo,
  Platform,
} from 'salesforce-metadata-visualizer';
```

## 🔍 Utilities

### XML Parsing

```typescript
import { xmlParser } from 'salesforce-metadata-visualizer/sdk/utils';

const data = await xmlParser.parse(xmlString);
```

### HTML Builder

```typescript
import { htmlBuilder } from 'salesforce-metadata-visualizer/sdk/utils';

const html = htmlBuilder
  .create()
  .addStyle('body { margin: 0; }')
  .addScript('console.log("Ready")')
  .addContent('<div>Content</div>')
  .build();
```

### Logger

```typescript
import { logger } from 'salesforce-metadata-visualizer/sdk/utils';

logger.info('Processing metadata...');
logger.error('Failed to parse', error);
logger.debug('Detailed info', data);
```

## 📦 Package Exports

```typescript
// Core classes
import { VisualizationEngine, PluginManager } from 'salesforce-metadata-visualizer';

// SDK for plugin development
import { BaseVisualizer, BaseParser, BaseRenderer } from 'salesforce-metadata-visualizer/sdk';

// Contracts/Interfaces
import type { IMetadataVisualizer } from 'salesforce-metadata-visualizer/sdk/contracts';

// Utilities
import { xmlParser, htmlBuilder } from 'salesforce-metadata-visualizer/sdk/utils';

// Adapters
import { createVSCodeContext } from 'salesforce-metadata-visualizer/adapters';
```

---

**Happy visualizing! 🎨**
