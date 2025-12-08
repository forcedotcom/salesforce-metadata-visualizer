# Salesforce Metadata Visualizer

> 🚀 A powerful Salesforce Metadata Visualizer Framework for visualizing Salesforce metadata with interactive diagrams. Currently supports VS Code Extension.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue)](https://www.typescriptlang.org/)
[![VS Code](https://img.shields.io/badge/VS%20Code-1.86+-blue)](https://code.visualstudio.com/)
[![Node](https://img.shields.io/badge/Node.js-18+-green)](https://nodejs.org/)

## 📖 Overview

Salesforce Metadata Visualizer is a comprehensive monorepo containing a **platform agnostic framework** and a **VS Code extension** for visualizing Salesforce metadata. It provides interactive, real-time visualizations of registered Salesforce Metadata Types.

### ✨ Key Features

#### 🎯 Framework Capabilities

- 🔌 **Plugin-Based Architecture** - Extensible framework that discovers and registers metadata visualizers dynamically
- 🌐 **Platform Agnostic** - Core framework works across VS Code, CLI tools, browsers, and other environments
- 📦 **Modular Design** - Clean separation between parsers, renderers, and platform adapters
- 🎨 **Visualization Panel System** - Flexible panel management for displaying metadata visualizations and previews
- 🔄 **Multiple Visualization Modes** - Supports different display modes (Easy Mode, Pro Code Mode) configurable per platform
- 🧩 **Custom Visualizer Support** - Easy to use SDK for building and registering new metadata type visualizers by third parties.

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
│   │   ├── dist/                     # Compiled output
│   │   └── package.json
│   ├── framework/                    # Platform-agnostic core framework
│   │   ├── src/                      # TypeScript source
│   │   ├── dist/                     # Compiled output
│   │   └── package.json
│   └── visualizer-vscode-ext/         # VS Code extension
│       ├── src/                      # Extension source
│       ├── dist/                     # Webpack bundle
│       └── package.json
└── package.json                       # Workspace root (workspaces: ["packages/*"])
```

### 📦 Packages in This Monorepo

- **[Core SDK](packages/core-sdk/)** - Foundation SDK with abstractions and contracts
- **[Framework](packages/framework/)** - Core visualization engine with plugin system (depends on SDK)
- **[VS Code Extension](packages/visualizer-vscode-ext/)** - VS Code Extension that will be exposed in Marketplace (depends on Framework)

### 🔌 Related Repository (Separate)

- **[Plugins](https://github.com/forcedotcom/salesforce-metadata-plugins)** - Plugin implementations (separate repository)
  - Bundled into the extension during build

## 🚀 Getting Started

For local development setup, installation instructions, build procedures, and development workflows, please see the **[DEVELOPMENT.md](./DEVELOPMENT.md)** guide.

---

## 📄 License

This project is licensed under the **BSD 3-Clause License**.

See the [LICENSE.txt](./LICENSE.txt) file for full license text.

Copyright (c) 2025, salesforce.com, inc. All rights reserved.
