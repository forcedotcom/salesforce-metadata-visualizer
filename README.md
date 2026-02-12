# Salesforce Metadata Visualizer

> 🚀 A powerful Salesforce Metadata Visualizer Framework for visualizing Salesforce metadata with interactive diagrams. Currently supports VS Code Extension.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue)](https://www.typescriptlang.org/)
[![VS Code](https://img.shields.io/badge/VS%20Code-1.86+-blue)](https://code.visualstudio.com/)
[![Node](https://img.shields.io/badge/Node.js-18+-green)](https://nodejs.org/)

## 📖 Overview

Salesforce Metadata Visualizer is a comprehensive monorepo containing a **platform-agnostic framework** and a **VS Code extension** for visualizing Salesforce metadata. It provides interactive, real-time visualizations of registered Salesforce Metadata Types.

### ✨ Key Features

#### 🎯 Framework Capabilities

- 🔌 **Plugin-Based Architecture** - Extensible framework that discovers and registers metadata visualizers dynamically
- 🌐 **Platform Agnostic** - Core framework works across VS Code, CLI tools, browsers, and other environments
- 📦 **Modular Design** - Clean separation between parsers, renderers, and platform adapters
- ✅ **Contract Enforcement** - Framework validates plugin metadata and structure at load time
- 🎨 **React-Based Visualizations** - Plugins can build React UIs that are automatically detected and rendered
- 🔄 **Multiple Visualization Modes** - Supports different display modes (Easy Mode, Pro Code Mode) configurable per platform
- 🧩 **Type-Safe SDK** - Full TypeScript support with comprehensive type definitions

#### 💎 Current Visualizations

- 📊 **Registered Metadata Types** - Displays all registered visualizers for Objects, Flows, Lightning Pages, and Permission Sets
- 🔷 **Interactive Previews** - Side by side or full screen visualization panels based on selected mode
- 🖱️ **Rich Interactions** - Click, zoom, and pan through complex metadata structures
- 🎨 **Professional Rendering** - Modern dark theme with syntax highlighting and color-coded elements
- 🔄 **Live Updates** - Real time refresh when metadata files are saved

## 🏗️ Repository Structure

This is a **monorepo** containing the framework and VS Code extension:

```
salesforce-metadata-visualizer/       # This monorepo
├── packages/
│   ├── core-sdk/                     # Core SDK (foundation)
│   │   ├── src/                      # TypeScript source
│   │   │   ├── sdk/
│   │   │   │   ├── contracts/       # Plugin contracts (IVisualizationPlugin, etc.)
│   │   │   │   ├── abstractions/    # Platform abstractions (IPlatformContext, etc.)
│   │   │   │   └── react/           # React utilities (HtmlVizGenerator)
│   │   │   └── index.ts
│   │   ├── dist/                     # Compiled output
│   │   └── package.json
│   ├── framework/                    # Platform-agnostic core framework
│   │   ├── src/                      # TypeScript source
│   │   │   ├── core/
│   │   │   │   ├── PluginManager.ts    # Plugin loading and registration
│   │   │   │   └── VisualizationEngine.ts  # Visualization orchestration
│   │   │   └── index.ts
│   │   ├── dist/                     # Compiled output
│   │   └── package.json
│   └── visualizer-vscode-ext/         # VS Code extension
│       ├── src/                      # Extension source
│       │   ├── extension.ts          # Extension entry point
│       │   ├── activation/           # Command and listener registration
│       │   ├── adapters/             # VS Code platform adapters
│       │   └── visualization/       # VS Code-specific visualization logic
│       ├── dist/                     # Webpack bundle
│       └── package.json
└── package.json                       # Workspace root (workspaces: ["packages/*"])
```

### 📦 Packages in This Monorepo

- **[Core SDK](packages/core-sdk/)** (`@salesforce/metadata-core-sdk`)
  - Foundation SDK with plugin contracts (`IVisualizationPlugin`, `IMetadataParser`)
  - Platform abstractions (`IPlatformContext`, `IFileSystem`, `ILogger`)
  - React utilities (`HtmlVizGenerator` for React-based visualizations)
  - Type definitions (`MetadataPluginInfo`, `ValidationResult`, etc.)

- **[Framework](packages/framework/)** (`@salesforce/metadata-visualizer-core`)
  - Core visualization engine (`VisualizationEngine`)
  - Plugin management (`PluginManager` - loads and validates plugins)
  - Platform-agnostic visualization orchestration
  - Depends on: `core-sdk`

- **[VS Code Extension](packages/visualizer-vscode-ext/)**
  - VS Code extension implementation
  - Platform adapters (VS Code file system, logger, webview management)
  - Visualization mode management (Easy Mode, Pro Code Mode)
  - Depends on: `framework`, `core-sdk`

### 🔌 Related Repository (Separate)

- **[Plugins](https://github.com/forcedotcom/salesforce-metadata-plugins)** (`@salesforce/metadata-plugins`)
  - Plugin implementations (Object, Flow, Flexipage, PermissionSet visualizers)
  - Each plugin implements `IVisualizationPlugin` interface
  - Plugins can include React UIs for rich visualizations
  - Bundled into the extension during build

## 🏛️ Architecture

### Dependency Flow

```
VS Code Extension
    ├──→ Framework (VisualizationEngine, PluginManager) [direct]
    │       ↓
    │   Core SDK (Contracts, Abstractions) [transitive]
    │       ↑
    └──→ Core SDK (direct - for platform abstractions)
            ↑
    Plugins (Implement IVisualizationPlugin)
```

**Note:** VS Code Extension has:

- **Direct dependency** on Framework (`@salesforce/metadata-visualizer-core`)
- **Direct dependency** on Core SDK (`@salesforce/metadata-core-sdk`) to implement platform abstractions (`IPlatformContext`, `IFileSystem`, `ILogger`)
- Framework also depends on Core SDK

### Plugin Contract

All plugins must implement `IVisualizationPlugin`:

```typescript
interface IVisualizationPlugin<TData = any> {
  /**
   * Get plugin metadata (mandatory hook)
   * Framework calls this during plugin registration
   */
  getMetadataPluginInfo(): MetadataPluginInfo;

  /**
   * Parser for extracting structured data (required)
   */
  parser: IMetadataParser<TData>;

  /**
   * Check if plugin can handle file (required)
   */
  canHandle(filePath: string): boolean;

  /**
   * Initialize plugin (required)
   */
  initialize(context: IPlatformContext): Promise<void>;

  /**
   * Dispose resources (optional)
   */
  dispose?(): void;
}
```

**Note**: Rendering is handled automatically by the framework. The framework auto-detects React builds by checking for `ui/` directory in plugin build outputs.
}

```

### Metadata Contract Enforcement

The framework enforces plugin metadata requirements:

- ✅ `metadata.id` must match plugin folder name
- ✅ All required fields validated (`id`, `name`, `author`, `filePatterns`)
- ✅ TypeScript enforces plugin structure (`parser`, `canHandle`, etc.)
- ✅ Validation happens at plugin load time with clear error messages

### Visualization Flow

```

1. User opens metadata file
   ↓
2. Framework finds plugin via canHandle()
   ↓
3. Plugin parses XML → structured data
   ↓
4. Framework auto-detects React build in ui/ directory
   ↓
5. Framework generates HTML using HtmlVizGenerator (injects data into React HTML)
   ↓
6. Framework displays HTML in VS Code webview

````

**Rendering**: The framework automatically handles rendering.. Instead, the framework detects React builds and uses `HtmlVizGenerator` to inject plugin data.

## 🚀 Getting Started

For local development setup, installation instructions, build procedures, and development workflows, please see the **[DEVELOPMENT.md](./DEVELOPMENT.md)** guide.

### Quick Build

```bash
# Install dependencies
npm install

# Build all packages (handles dependencies automatically)
npm run build

# Or build individually (in correct order)
npm run build:core-sdk      # 1. Build SDK first
npm run build:framework     # 2. Build framework
npm run build:visualizer    # 3. Build extension
````

### Development

```bash
# Watch mode for all packages
npm run watch

# Run tests
npm test

# Lint and format
npm run lint
npm run format
```

## 📚 Package Documentation

- **[Core SDK README](packages/core-sdk/README.md)** - SDK contracts and utilities
- **[Framework README](packages/framework/README.md)** - Framework API and usage
- **[Extension README](packages/visualizer-vscode-ext/README.md)** - VS Code extension details

## 🔧 Key Concepts

### Plugin Metadata

Plugins provide metadata via `getMetadataPluginInfo()` hook:

```typescript
{
  id: 'object',              // Must match folder name!
  name: 'Object Visualizer',
  description: 'Visualizes Salesforce Objects',
  author: 'Object Team',
  filePatterns: ['.object-meta.xml']
}
```

### React-Based Visualizations

Plugins can build React UIs with automatic platform integration:

1. Create React app in `src/plugins/<id>/ui/`
2. Build with Vite (configured in `vite.config.ts`)
3. Framework auto-detects React builds in `dist/plugins/<id>/ui/`
4. Use `HtmlVizGenerator` from SDK to inject plugin data

#### Platform Styles & Theme Integration

Framework provides VS Code theme integration:

- **Automatic CSS injection**: Platform CSS links injected into plugin HTML during build
- **Theme synchronization**: React UIs adapt to VS Code Light, Dark, and High Contrast themes
- **Design system**: Design tokens available via `@salesforce/metadata-core-sdk/design-system`

### Platform Abstractions

Framework uses platform abstractions for portability:

- `IPlatformContext` - Provides file system, logger, React builds path
- `IFileSystem` - Platform-agnostic file operations
- `ILogger` - Platform-agnostic logging

## 🧪 Testing

```bash
# Run all tests
npm test

# Run framework tests
npm run test:framework

# Run extension tests
npm run test:visualizer

# Run with coverage
npm run test -- --coverage
```

## 📝 Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for contribution guidelines.

## 📄 License

This project is licensed under the **BSD 3-Clause License**.

See the [LICENSE.txt](./LICENSE.txt) file for full license text.

Copyright (c) 2025, Salesforce, Inc. All rights reserved.
