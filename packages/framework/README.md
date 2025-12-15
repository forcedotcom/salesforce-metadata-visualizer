# @salesforce/metadata-visualizer-core

> 🎯 Platform-agnostic framework for visualizing Salesforce metadata with an extensible plugin system

[![Node](https://img.shields.io/badge/Node.js-18+-green)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue)](https://www.typescriptlang.org/)

## 📖 Overview

The Salesforce Metadata Visualizer Framework is a **platform-agnostic** TypeScript library for building metadata visualization tools. It provides a plugin-based architecture that works across VS Code, CLI tools, web applications, and other environments.

## ✨ Features

- 🌍 **Platform-Agnostic** - Works in VS Code, Node.js, browsers, and more
- 🔌 **Plugin-Based Architecture** - Extensible system for custom visualizers
- 📦 **Modular Design** - Clean separation of concerns (parse → render → display)
- 🔒 **Type-Safe** - Full TypeScript support with comprehensive type definitions
- ⚡ **Lightweight** - Minimal dependencies, focused API
- ✅ **Contract Enforcement** - Framework validates plugin metadata and structure

## 📦 Installation

```bash
npm install @salesforce/metadata-visualizer-core
```

## 🚀 Quick Start

### Basic Usage

```typescript
import {
  PluginManager,
  VisualizationEngine,
} from '@salesforce/metadata-visualizer-core';
import { IPlatformContext } from '@salesforce/metadata-core-sdk';
import { getAllVisualizers } from '@salesforce/metadata-plugins';

// Initialize framework with platform context
const context: IPlatformContext = /* your platform context */;
const pluginManager = new PluginManager(context);
const engine = new VisualizationEngine(context, pluginManager);

// Load plugins (automatically loads from @salesforce/metadata-plugins via getAllVisualizers())
await pluginManager.loadPlugins();

// Visualize a metadata file
const result = await engine.visualize('/path/to/Account.object-meta.xml');
console.log(result.rendered.html);
```

## 🏗️ Architecture

The framework follows a layered architecture:

```
┌─────────────────────────────────────────┐
│   Platform Layer                        │
│   - VS Code, Node.js, Browser          │
│   - IPlatformContext (IFileSystem, ILogger) │
└──────────────────┬──────────────────────┘
                   │
┌──────────────────▼──────────────────────┐
│   Core Framework                        │
│   - VisualizationEngine                 │
│   - PluginManager                       │
└──────────────────┬──────────────────────┘
                   │
┌──────────────────▼──────────────────────┐
│   Plugin System (SDK)                   │
│   - IVisualizationPlugin                │
│   - IMetadataParser                     │
│   - MetadataPluginInfo                  │
└─────────────────────────────────────────┘
```

### Data Flow

```
1. Input: Metadata File
   ↓
2. Plugin Discovery: Find plugin via canHandle()
   ↓
3. Parser: Extract structured data
   ↓
4. Framework Auto-Detection: Check for React build in ui/ directory
   ↓
5. Framework Rendering: Generate HTML from React build (using HtmlVizGenerator)
   ↓
6. UI Renderer: Display in platform (webview, browser, etc.)
```

**Rendering**: The framework automatically handles rendering by:

- Detecting React builds in `dist/plugins/{pluginId}/ui/` directory
- Using `HtmlVizGenerator` to inject plugin data into React HTML
- Plugins don't need to implement a `render()` method

## 📚 Core API

### VisualizationEngine

Main entry point for visualizing metadata.

```typescript
class VisualizationEngine {
  constructor(context: IPlatformContext, pluginManager: PluginManager);

  /**
   * Visualize and render a metadata file
   * @param filePath - Path to metadata file
   * @returns Complete visualization result with rendered content
   */
  async visualize<T = any>(filePath: string): Promise<VisualizationResult<T>>;
}
```

### PluginManager

Manages plugin registration and lifecycle.

```typescript
class PluginManager {
  constructor(context: IPlatformContext);

  /**
   * Load plugins from plugin package
   * Automatically loads plugins from @salesforce/metadata-plugins via getAllVisualizers()
   *
   * Framework responsibilities:
   * - Calls getMetadataPluginInfo() hook on each plugin
   * - Validates plugin metadata (id, name, author, filePatterns)
   * - Validates plugin structure (parser, canHandle, initialize, render)
   * - Initializes plugins with platform context
   * - Registers plugins in internal registry
   * - Handles errors and logs results
   *
   * @returns Number of successfully loaded plugins
   */
  async loadPlugins(): Promise<number>;

  /**
   * Find plugin that can handle the given file path
   */
  findVisualizerPluginForFile(filePath: string): IVisualizationPlugin | undefined;

  /**
   * Get all registered plugins
   */
  getAllPlugins(): IVisualizationPlugin[];
}
```

### Platform Context

Provides platform-specific implementations.

```typescript
interface IPlatformContext {
  readonly fileSystem: IFileSystem; // File operations
  readonly logger: ILogger; // Logging
  readonly reactBuildsBasePath: string; // Base path for React builds
}
```

## 🧩 Building Plugins

### Plugin Contract

Every plugin implements `IVisualizationPlugin`:

```typescript
interface IVisualizationPlugin<TData = any> {
  /**
   * Get plugin metadata information (mandatory hook)
   * Framework calls this during plugin registration
   */
  getMetadataPluginInfo(): MetadataPluginInfo;

  /**
   * Parser for extracting structured data from metadata files (required)
   */
  parser: IMetadataParser<TData>;

  /**
   * Check if this plugin can handle the given file path (required)
   */
  canHandle(filePath: string): boolean;

  /**
   * Initialize plugin with platform context (required)
   */
  initialize(context: IPlatformContext): Promise<void>;

  /**
   * Dispose plugin resources (optional)
   */
  dispose?(): void;
}
```

**Note**: Rendering is handled automatically by the framework. The framework auto-detects React builds by checking for `ui/` directory in plugin build outputs. Plugins don't need to implement a `render()` method.
}

````

### Metadata Contract

Plugins must provide metadata via `getMetadataPluginInfo()`:

```typescript
interface MetadataPluginInfo {
  /**
   * Unique identifier for the plugin.
   * Must match the plugin folder name (e.g., 'object' for plugins/object/)
   */
  id: string;

  name: string; // Human-readable name
  description: string; // Plugin description
  author: string; // Plugin author/team
  filePatterns: string[]; // File patterns this plugin handles (e.g., ['.object-meta.xml'])
}
````

### Example: Custom Object Visualizer

```typescript
import {
  IVisualizationPlugin,
  MetadataPluginInfo,
  IMetadataParser,
  IPlatformContext,
} from '@salesforce/metadata-core-sdk';

interface ObjectMetadata {
  name: string;
  fields: Field[];
}

class ObjectParser implements IMetadataParser<ObjectMetadata> {
  async parse(filePath: string): Promise<ObjectMetadata> {
    // Parse XML and return structured data
    return { name: 'Account', fields: [] };
  }
}

export class ObjectVisualizer implements IVisualizationPlugin<ObjectMetadata> {
  // Cache metadata for efficiency (return same instance)
  private readonly pluginMetadata: MetadataPluginInfo = {
    id: 'object', // Must match folder name
    name: 'Object Visualizer',
    description: 'Visualize Salesforce Custom Objects',
    author: 'Object Team',
    filePatterns: ['.object-meta.xml'],
  };

  readonly parser: IMetadataParser<ObjectMetadata>;

  constructor() {
    this.parser = new ObjectParser();
  }

  getMetadataPluginInfo(): MetadataPluginInfo {
    return this.pluginMetadata; // Return cached instance
  }

  canHandle(filePath: string): boolean {
    return filePath.endsWith('.object-meta.xml');
  }

  async initialize(context: IPlatformContext): Promise<void> {
    // Initialize plugin with platform context
  }

  // Note: No render() method needed!
  // Framework auto-detects React builds and handles rendering automatically
}
```

### Plugin Lifecycle

1. **Registration**: Framework calls `getMetadataPluginInfo()` and validates metadata
2. **Initialization**: Framework calls `initialize(context)` once
3. **File Handling**: Framework calls `canHandle(filePath)` to find matching plugin
4. **Parsing**: Framework calls `parser.parse(filePath)` to extract data
5. **Rendering**: Framework auto-detects React builds in `ui/` directory and handles rendering automatically
6. **Disposal**: Framework calls `dispose()` when plugin is unloaded

## 🔧 Plugin Metadata Validation

The framework enforces plugin metadata contract:

- ✅ Validates `id` is non-empty string (must match folder name)
- ✅ Validates `name` is non-empty string
- ✅ Validates `author` is non-empty string
- ✅ Validates `filePatterns` is non-empty array
- ✅ Validates each pattern is non-empty string
- ✅ TypeScript enforces plugin structure (`parser`, `canHandle`, etc.)

## 🧪 Testing

```bash
# Run unit tests
npm test

# Run with coverage
npm run test:coverage

# Watch mode
npm run test:watch
```

## 📝 TypeScript Types

The framework is fully typed. Import types as needed:

```typescript
import type {
  IVisualizationPlugin,
  IMetadataParser,
  MetadataPluginInfo,
  IPlatformContext,
  VisualizationResult,
} from '@salesforce/metadata-core-sdk';
```

## 📦 Package Exports

```typescript
// Core classes
import {
  PluginManager,
  VisualizationEngine,
  VisualizationResult,
} from '@salesforce/metadata-visualizer-core';

// Platform abstractions
import {
  IPlatformContext,
  IFileSystem,
  ILogger,
} from '@salesforce/metadata-visualizer-core/abstractions';
```

---

**Happy visualizing! 🎨**
