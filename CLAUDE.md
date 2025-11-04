# Salesforce Metadata Visualizer - Architecture Documentation

> This file provides comprehensive context for Claude about the project architecture and structure.

## Project Overview

The Salesforce Metadata Visualizer provides a platform-agnostic framework for visualizing Salesforce metadata with an extensible plugin system using **dynamic npm package installation**.

## New Architecture (Dynamic Plugin Loading)

### Framework Core (`packages/framework/`)
- **Platform-agnostic** TypeScript library
- Exports: `PluginManager`, `VisualizationEngine`, abstractions, SDK
- No platform dependencies (VS Code, Node.js, etc.)

### VS Code Extension (`packages/vscode-extension/`)
- **Minimal footprint** (~180KB) - no plugins bundled
- Implements platform abstractions for VS Code environment
- **Dynamic plugin installation** on activation
- Uses VS Code's `globalStoragePath` for plugin storage

### Plugin System (NPM Packages)
- **Individual npm packages** for each plugin type:
  - `@salesforce-metadata-viz/plugin-object`
  - `@salesforce-metadata-viz/plugin-flow`
  - `@salesforce-metadata-viz/plugin-flexipage`
  - `@salesforce-metadata-viz/plugin-permissionset`
  - `@salesforce-metadata-viz/plugin-lwc`
- **Runtime installation** via npm programmatic API
- **Lazy loading** using require() from installed packages

## Key Files and Their Purposes

### Framework Files
- `packages/framework/src/index.ts` - Public API exports
- `packages/framework/src/core/PluginManager.ts` - Plugin lifecycle management
- `packages/framework/src/core/VisualizationEngine.ts` - Visualization orchestration
- `packages/framework/src/abstractions/` - Platform interfaces (file system, UI, etc.)

### Extension Files
- `packages/vscode-extension/src/extension.ts` - Extension entry point with background plugin installation
- `packages/vscode-extension/src/activation/initializeFramework.ts` - Framework setup
- `packages/vscode-extension/src/adapters/VSCodePlatformContext.ts` - Platform implementation
- `packages/vscode-extension/src/adapters/VSCodePluginProvider.ts` - Dynamic plugin loading from npm packages
- `packages/vscode-extension/src/utils/PluginInstaller.ts` - npm package installation manager
- `packages/vscode-extension/src/config/PluginRegistry.json` - Static registry of available npm packages

## Development Workflow

### Common Commands

#### Framework Development
```bash
npm run build:framework          # Build core framework
npm run test:framework          # Test framework
```

#### Extension Development
```bash
npm run build:extension         # Build VS Code extension (minimal size)
npm run watch                   # Watch mode for development
npm run package:extension       # Create VSIX package (~180KB)
```

#### Plugin Development (in salesforce-metadata-plugins repo)
```bash
npm run build:plugins           # Build all plugin packages
npm run publish:plugins         # Publish to npm registry
npm run test:object            # Test specific plugin
```

#### Full Build Pipeline
```bash
npm run verify                  # Lint + typecheck + build + test
```

## Plugin Architecture

### Plugin Package Structure
Each plugin is an independent npm package:
```
@salesforce-metadata-viz/plugin-{type}/
├── package.json          # npm package configuration
├── index.ts             # Main export (e.g., export { ObjectVisualizer })
├── tsconfig.json        # TypeScript configuration
├── {Type}Visualizer.ts  # Main visualizer class
├── {Type}Parser.ts      # Metadata parser
├── {Type}Renderer.ts    # UI renderer
├── types/               # TypeScript type definitions
├── assets/              # Static assets (HTML, CSS, images)
└── webview/             # Web view components
```

### Plugin Interface
Plugins implement `IMetadataVisualizer<T>` interface:
```typescript
interface IMetadataVisualizer<T> {
  id: string;
  name: string;
  filePatterns: string[];
  canVisualize(metadata: T): boolean;
  visualize(metadata: T, context: IPlatformContext): Promise<VisualizationResult>;
}
```

### Plugin Installation Flow
1. **Extension Activation**: VS Code loads extension (~180KB)
2. **Background Installation**: Extension installs plugins from npm to globalStoragePath
3. **File Opening**: User opens Salesforce metadata file
4. **Plugin Discovery**: Framework finds matching plugin from registry
5. **Dynamic Loading**: Plugin loaded via require() from installed npm package
6. **Visualization**: Plugin processes and renders metadata

## VS Code Integration

### Custom Editor Provider
- Registers `salesforce.metadataEditor` for `-meta.xml` files
- Supports both "Easy Mode" (full-screen) and "Pro Code" (side panel) modes
- Integrates with VS Code's editor lifecycle

### Platform Adapters
- **VSCodeFileSystem**: File operations using VS Code API
- **VSCodeLogger**: Logging to VS Code output channel
- **VSCodeConfigStore**: Configuration via VS Code settings
- **VSCodeUIRenderer**: WebView-based visualization panels

### Configuration Management
```json
// VS Code settings integration:
{
  "salesforce-metadata-visualizer.mode": "proCode",
  "salesforceMetadataVisualizer.enabledPlugins": ["*"]
}
```

## Benefits of New Architecture

### Performance Benefits
- **Constant Extension Size**: ~180KB regardless of plugin count
- **Fast Installation**: Users get extension immediately from marketplace
- **Background Loading**: Plugins install without blocking extension activation
- **Efficient Memory**: Only loaded plugins consume memory

### Scalability Benefits
- **Unlimited Plugins**: No VS Code marketplace size limits (50MB)
- **Independent Updates**: Plugins update without republishing extension
- **Selective Installation**: Install only needed plugins
- **Version Management**: Semantic versioning for plugin compatibility

## Future Extensibility

### Planned Enhancements
- **CLI Tool**: Command-line visualization generation
- **Web Interface**: Browser-based metadata exploration
- **AI Integration**: Intelligent metadata analysis
- **Export Formats**: PDF, PNG, SVG diagram export
- **Collaboration**: Shared visualization sessions

### Plugin Ecosystem
```
Current:    5 core plugins as npm packages
Roadmap:    15+ plugins covering all Salesforce metadata types
Community:  Open npm publishing for third-party plugins
Registry:   Centralized plugin discovery via npm
```

### Plugin Development Guide
1. **Create Package**: Use template from existing plugin
2. **Implement Interface**: Extend BaseVisualizer class
3. **Add to Registry**: Update PluginRegistry.json
4. **Publish**: `npm publish @salesforce-metadata-viz/plugin-{name}`
5. **Test**: Extension automatically discovers and installs