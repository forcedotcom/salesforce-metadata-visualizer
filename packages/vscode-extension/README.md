# Salesforce Metadata Visualizer (VS Code Extension)

VS Code extension for visualizing Salesforce metadata with interactive diagrams.

## ✨ Features

- **Data Model Visualization (ERD)**: Visualize Salesforce object relationships
- **Flow Visualization**: Interactive flow diagrams
- **FlexiPage Visualization**: Lightning page layouts
- **Permission Set Visualization**: Permission matrices
- **Easy Mode**: Full-screen custom editors
- **Pro Code Mode**: Text editor + side panel preview

## 📦 Installation

### From VS Code Marketplace

1. Open VS Code
2. Go to Extensions (Ctrl+Shift+X / Cmd+Shift+X)
3. Search for "Salesforce Metadata Visualizer"
4. Click Install

### From VSIX

```bash
code --install-extension salesforce-metadata-visualizer-vscode-2.0.0.vsix
```

## 🚀 Usage

### Pro Code Mode (Default)

1. Open a Salesforce metadata file (e.g., `Account.object-meta.xml`)
2. The visualization appears automatically in a side panel
3. Edit the XML and see live updates

### Easy Mode

1. Run command: `Salesforce: Switch to Easy Mode`
2. Open a metadata file
3. Full-screen custom editor opens

### Commands

- `Salesforce: Show Metadata Visualizer` - Show visualization for current file
- `Salesforce: Refresh Metadata Preview` - Refresh the visualization
- `Salesforce: List Visualizer Plugins` - List available plugins
- `Salesforce: Switch to Easy Mode` - Enable full-screen editors
- `Salesforce: Switch to Pro Mode` - Enable text + side panel mode

## ⚙️ Configuration

### Settings

```json
{
  // Visualization mode
  "salesforce-metadata-visualizer.mode": "proCode", // or "easyMode"

  // Enabled plugins
  "salesforceMetadataVisualizer.enabledPlugins": ["*"] // or specific IDs
}
```

## 🔌 Supported Metadata Types

- **CustomObject** (`.object-meta.xml`) - ERD visualization
- **Flow** (`.flow-meta.xml`) - Flow diagrams
- **FlexiPage** (`.flexipage-meta.xml`) - Page layouts
- **PermissionSet** (`.permissionset-meta.xml`) - Permission matrices

## 🏗️ Architecture

This extension is a thin wrapper around the [salesforce-metadata-visualizer](../framework) framework:

```
VS Code Extension (this package)
    ↓
Framework Package (platform-agnostic)
    ↓
Plugin System
```

## 🔧 Development

See [Development Guide](../../docs/DEVELOPMENT.md) for details.

## 📄 License

MIT

## 🔗 Links

- [Framework Package](../framework)
- [Plugin Repository](https://github.com/salesforce/salesforce-metadata-visualizer-plugins)
- [Documentation](../../docs)
