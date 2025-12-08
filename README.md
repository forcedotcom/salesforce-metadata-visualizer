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
│   ├── framework/                    # Platform-agnostic core framework
│   │   ├── src/                      # TypeScript source
│   │   ├── dist/                     # Compiled output
│   │   └── package.json
│   └── visualizer-vscode-ext/        # VS Code extension
│       ├── src/                      # Extension source
│       ├── dist/                     # Webpack bundle
│       └── package.json
└── package.json                       # Workspace root (workspaces: ["packages/*"])
```

### 📦 Packages in This Monorepo

- **[Framework](packages/framework/)** - Core visualization engine with plugin system
- **[VS Code Extension](packages/visualizer-vscode-ext/)** - VS Code Extension that will be exposed in Marketplace

### 🔌 Related Repository (Separate)

- **[Plugins](https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-plugins-visualizer)** - Plugin implementations (separate repository)
  - Bundled into the extension during build

## 🚀 Quick Start

### Prerequisites

- **Node.js** 18.x or higher
- **npm** 9.x or higher
- **VS Code** 1.86.0 or higher (for extension development)

### 🎯 Easy Setup (Recommended)

For quick and automated setup, download and execute our setup script:

```bash
# Download the setup script
curl -O https://git.soma.salesforce.com/es-platform-ai/sme-development/raw/main/setup-visualizer-dev-environment.sh

# Make it executable
chmod +x setup-visualizer-dev-environment.sh

# Run the script
./setup-visualizer-dev-environment.sh
```

**What the script does:**

- ✅ Automatically clones the framework repository
- ✅ Automatically clones the plugins repository
- ✅ Installs all dependencies
- ✅ Builds both framework and extension
- ✅ Sets up the complete development environment

**After the script completes:**

1. Open the `salesforce-metadata-visualizer` folder in VS Code
2. Press `F5` to launch the Extension Development Host
3. Start developing!

---

### 🔧 Manual Installation

If you prefer manual setup or need more control:

#### 1. Clone the Repository

```bash
git clone https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer
cd salesforce-metadata-visualizer
```

#### 2. Clone the Plugins Repository (Required)

The extension requires the plugins repository as a sibling directory:

```bash
cd ..
git clone https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-plugins-visualizer
cd salesforce-metadata-visualizer
```

#### 3. Install Dependencies

```bash
npm install
```

This installs dependencies for all packages in the monorepo.

#### 4. Build All Packages

```bash
npm run build
```

This builds the framework and extension.

### 📦 Using the VS Code Extension

#### Option A: Install from VSIX (Recommended)

```bash
# Build the extension
npm run package:extension

# Install in VS Code
code --install-extension salesforce-metadata-visualizer-vscode-1.0.0.vsix
```

#### Option B: Development Mode

```bash
# Open in VS Code
code .

# Press F5 to launch Extension Development Host
```

## 💻 Development

### Automation & Best Practices

To ensure code quality and consistency, this repository employs several automated checks:

*   **Commit Messages**: Must follow [Conventional Commits](https://www.conventionalcommits.org/) (e.g., `feat(core): add new mode`, `fix: resolve crash`).
*   **Pre-commit**: Automatically runs `eslint --fix` and `prettier --write` on staged files.
*   **Pre-push**: Automatically runs tests to prevent broken code from being pushed.

### Project Scripts

```bash
# Install dependencies (all packages)
npm install

# Build all packages
npm run build
npm run build:framework      # Build framework only
npm run build:extension      # Build extension only

# Watch mode (auto-rebuild)
npm run watch

# Run tests
npm run test
npm run test:framework
npm run test:extension

# Lint & format
npm run lint
npm run lint:fix

# Clean build artifacts
npm run clean

# Package extension as VSIX
npm run package:extension
```

### Development Workflow

1. **Make changes** to framework or extension code
2. **Build**: `npm run build` (or run watch mode)
3. **Test**: Press `F5` in VS Code to launch Extension Development Host
4. **Reload**: Press `Cmd+R` / `Ctrl+R` in Extension Development Host to reload
5. **Debug**: Use VS Code's built-in debugger with breakpoints

### Adding New Metadata Types

The plugin architecture makes it easy to add support for new metadata types:

1. **Create a new plugin** in `salesforce-metadata-plugins-visualizer/src/visualizers/`
2. **Implement the interfaces**:
   - `IMetadataParser` - Parse XML metadata
   - `IMetadataRenderer` - Generate HTML visualization
   - `IMetadataVisualizer` - Combine parser + renderer
3. **Register the plugin** in the extension
4. **Test** with sample metadata files

## 🧪 Testing

### Unit Tests

```bash
# Run all tests
npm run test

# Run tests with coverage
npm run test:coverage

# Run tests in watch mode
npm run test:watch
```

### Integration Tests

```bash
# Launch Extension Development Host
# Open test fixtures in _test-data-backup/
# Verify visualizations appear correctly
```

## 🐛 Troubleshooting

### Common Issues

**Extension not activating:**

- Check VS Code version (must be 1.86.0+)
- Reload window: `Cmd+Shift+P` → "Reload Window"
- Check output panel: View → Output → Salesforce Metadata Visualizer

**Visualization not showing:**

- Ensure file matches pattern: `*-meta.xml`
- Check for XML parsing errors in Developer Tools console
- Verify plugins are installed: Run "List Visualizer Plugins" command

**Build errors:**

- Clear node_modules: `rm -rf node_modules && npm install`
- Rebuild: `npm run clean && npm run build`

---

## 📄 License

This project is licensed under the **BSD 3-Clause License**.

See the [LICENSE.txt](./LICENSE.txt) file for full license text.

Copyright (c) 2025, salesforce.com, inc. All rights reserved.

---

**Made with ❤️ by the AI Software Construction - India Team**

**Enjoy visualizing & previewing your Salesforce metadata! 🚀**
