# Salesforce Metadata Visualizer for VS Code

> Interactive, real-time visualization of Salesforce metadata directly in VS Code

[![VS Code](https://img.shields.io/badge/VS%20Code-1.86+-blue)](https://code.visualstudio.com/)
[![Version](https://img.shields.io/badge/version-1.0.0-green)]()

## 📚 About

The Salesforce Metadata Visualizer is a VS Code extension that provides interactive, real-time visualizations for Salesforce metadata files. Built on a plugin-based framework, it automatically detects metadata types and renders appropriate visualizations—entity relationship diagrams for objects, flowcharts for flows, layout previews for flexipages, and more—directly in your editor.

## 🗂️ Structure

```
visualizer-vscode-ext/
├── src/
│   ├── extension.ts              # Extension entry point
│   ├── activation/               # Initialization logic
│   │   ├── initializeFramework.ts    # Framework initialization
│   │   ├── registerCommands.ts      # Command registration
│   │   └── registerListeners.ts     # Event listener registration
│   ├── adapters/                 # VS Code platform adapters
│   │   ├── VisualizerPlatformContext.ts  # Implements IPlatformContext
│   │   ├── VisualizerFileSystem.ts       # Implements IFileSystem
│   │   └── VisualizerLogger.ts          # Implements ILogger
│   ├── visualization/            # VS Code-specific visualization logic
│   │   ├── VSCodeVisualizationEngine.ts  # Extends VisualizationEngine
│   │   ├── VisualizationModeResolver.ts  # Mode resolution
│   │   ├── webview/                      # Webview management
│   │   └── modes/                         # Visualization modes
│   ├── utils/                    # Utility functions
│   └── types/                    # TypeScript types
├── dist/                         # Webpack output (includes bundled plugins)
├── webpack.config.js             # Webpack configuration
└── package.json                  # Extension manifest
```

### Platform Adapters

The extension implements platform abstractions from `@salesforce/metadata-core-sdk`:

- **`VisualizerPlatformContext`** - Implements `IPlatformContext`, providing VS Code file system, logger, and React builds path
- **`VisualizerFileSystem`** - Implements `IFileSystem`, wrapping VS Code workspace file operations
- **`VisualizerLogger`** - Implements `ILogger`, using VS Code OutputChannel for logging

### Dependencies

The extension depends on:

- **`@salesforce/metadata-visualizer-core`** - Core visualization engine providing `PluginManager` and `VisualizationEngine`
- **`@salesforce/metadata-core-sdk`** - Platform abstractions and types (`IPlatformContext`, `IFileSystem`, `ILogger`, `IVisualizationPlugin`, etc.)

## 🚀 Quick Start

### Installation

#### From VSIX (Recommended)

1. **Download** the latest VSIX file from releases
2. **Install** via command line:
   ```bash
   code --install-extension salesforcedx-vscode-metadata-visualizer-1.0.0.vsix
   ```
3. **Or install** via VS Code:
   - Open VS Code
   - Press `Cmd+Shift+P` (Mac) / `Ctrl+Shift+P` (Windows/Linux)
   - Type "Extensions: Install from VSIX"
   - Select the downloaded VSIX file

#### From VS Code Marketplace

_(Coming soon)_

1. Open VS Code
2. Go to Extensions (`Cmd+Shift+X` / `Ctrl+Shift+X`)
3. Search for "Salesforce Metadata Visualizer"
4. Click **Install**

### First Use

1. **Open a Salesforce project** with metadata files
2. **Click on any supported metadata file** (files ending with `-meta.xml`)
3. **The visualization appears automatically** in a side panel
4. **Interact** with the visualization by clicking, zooming, and exploring elements

## 🎯 Usage

### Pro Code Mode (Default)

The default mode shows your **text editor on the left** and **visualization on the right**.

**Features:**

- **Context-Aware Rendering**: Automatically displays the appropriate visualization based on metadata type
- **Multiple View Options**: Switch between different diagram types and views where applicable
- **Interactive Elements**: Click on any element to see detailed properties and information
- **Smart Highlighting**: Current file and selected elements highlighted with visual indicators
- **Rich Navigation**: Zoom, pan, and navigate through complex metadata structures
- **Color-Coded Display**: Elements styled with meaningful colors for better comprehension
- **Detailed Panels**: View comprehensive information in side panels when clicking elements

### Full-Screen Visualization

To maximize the visualization panel:

1. Open a visualization using the **Visualize** command or button
2. Click the **Full Screen Visualization** icon in the editor toolbar, or
3. Run the **Full Screen Visualization** command from the Command Palette

This toggles the visualization panel to full-screen mode. Click again to restore the split view.

### Interactive Features

**Display Options:**

- Multiple view types (diagrams, charts, matrices, layouts)
- Switchable visualization styles where applicable
- Color-coded elements for better comprehension
- Visual indicators for relationships and dependencies

**Interactions:**

- **Click elements** → View detailed information in side panels
- **Mouse wheel** → Zoom in/out for better navigation
- **Click + drag** → Pan around large visualizations
- **Toggle views** → Switch between different diagram types
- **Reset controls** → Return to original view state

## 📋 Commands

Access via Command Palette (`Cmd+Shift+P` / `Ctrl+Shift+P`):

| Command                     | Description                                          |
| --------------------------- | ---------------------------------------------------- |
| `Visualize`                 | Open visualization for the current or selected file  |
| `Full Screen Visualization` | Toggle full-screen mode for the active visualization |
| `List Visualizer Plugins`   | Show all available visualizer plugins                |

## ⚙️ Configuration

### Settings

Open Settings (`Cmd+,` / `Ctrl+,`) and search for "Salesforce Metadata Visualizer":

```json
{
  // Enabled plugins (use "*" for all, or specify plugin IDs)
  "sf.metadata.viz.ctx.enabledPlugins": ["*"]
}
```

### Feature Flags

You can enable or disable individual plugins and control plugin-specific features using the `advanced` settings object:

```json
{
  "salesforce.metadataVisualizer.advanced": {
    // Enable/disable specific plugins
    "flow.enabled": true,
    "object.enabled": true,

    // Plugin-specific feature flags
    "flow.debug": false,
    "object.showRelationships": true
  }
}
```

**How it works:**

- All plugins are enabled by default
- Set `"<pluginId>.enabled": false` to disable a specific plugin
- Plugin-specific flags use the format `"<pluginId>.<flagName>"`
- Changes require a window reload to take effect

### Workspace Settings

You can also configure per-workspace:

1. Create `.vscode/settings.json` in your project
2. Add configuration overrides

## 🔌 Supported Metadata Types

The extension automatically displays visualizations for **all registered Salesforce metadata types**. The framework dynamically discovers and loads visualizer plugins, providing:

- **Automatic File Detection**: Recognizes metadata files by pattern (`*-meta.xml`)
- **Context-Aware Rendering**: Displays appropriate visualization based on metadata type
- **Extensible Support**: New metadata types can be added through the plugin system

**Currently Registered Visualizers:**

- Data Models, Business Logic, Page Layouts, Security Configurations, and more

Run the command **"List Visualizer Plugins"** to see all available visualizers.

## 🛠️ Development

### Building from Source

```bash
# Install dependencies
npm install

# Build the extension
npm run compile

# Watch mode (auto-rebuild)
npm run watch

# Package as VSIX
npm run package
```

### Running in Development

1. **Open project** in VS Code: `code .`
2. **Press F5** to launch Extension Development Host
3. **Open a Salesforce project** in the development window
4. **Test** with metadata files

### Debugging

- **Set breakpoints** in TypeScript source files
- **Debug Console** shows extension output
- **Developer Tools**: `Help` → `Toggle Developer Tools`
- **Output Channel**: View → Output → "Salesforce Metadata Visualizer"

## 🐛 Troubleshooting

### Extension Not Activating

**Symptoms:** Extension doesn't load or activate

**Solutions:**

- Check VS Code version (must be 1.86.0+)
- Reload window: `Cmd+Shift+P` → "Reload Window"
- Check Output panel: View → Output → "Salesforce Metadata Visualizer"
- Reinstall extension

### Visualization Not Showing

**Symptoms:** Preview panel doesn't appear

**Solutions:**

- Verify file pattern: File must end with `-meta.xml`
- Check file content: Must be valid XML
- Run command manually: "Visualize"
- Check console for errors: `Help` → `Toggle Developer Tools`

### Performance Issues

**Symptoms:** Slow rendering or lag

**Solutions:**

- Close unused preview panels
- Reduce file size if possible
- Restart VS Code
- Check system resources

### XML Parsing Errors

**Symptoms:** "Failed to parse metadata" error

**Solutions:**

- Validate XML syntax
- Check for special characters
- Ensure proper encoding (UTF-8)
- Review file against Salesforce metadata schema

### Plugin Not Found

**Symptoms:** "No visualizer found for this metadata type"

**Solutions:**

- Run "List Visualizer Plugins" command
- Verify plugin installation
- Check `enabledPlugins` setting
- Reload VS Code window: `Cmd+Shift+P` → "Developer: Reload Window"

---

**Made with ❤️ by the AI Software Construction - India Team**
