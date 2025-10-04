# Salesforce Metadata Visualizer

A VS Code extension that provides a **side-by-side preview** of Salesforce metadata

## Features
- 🔷 **Automatic Preview**: Opens a Visualizer Panel automatically when you open any supported file
- ⚠️ **Smart File Detection**: Shows helpful messages for unsupported file types

    1. 🔷 **ERD Preview**: Opens a diagram panel automatically when you open any `.object-meta.xml` file
        - 📊 **Complete Data Model**: Shows ALL Salesforce objects in your workspace with their relationships
        - 🎯 **Smart Highlighting**: Highlights the currently opened object with a glowing effect
        - 🔄 **Live Updates**: Diagram updates automatically when you switch between object files or save changes
        - 🎨 **Beautiful Visualization**: Uses Mermaid.js to render clean, professional ERD diagrams
        - 🔗 **Relationship Details**: Shows Master-Detail and Lookup relationships with proper cardinality


## Setup Instructions

### Prerequisites

Before setting up the extension, ensure you have:

- **VS Code** version 1.75.0 or higher
- **Node.js** 18.x or higher (check with `node --version`)
- **npm** 9.x or higher (check with `npm --version`)

### Installation from Source

#### Step 1: Clone or Navigate to the Extension Directory

```bash
git clone <repository-url>
cd salesforce-metadata-visualizer
```

#### Step 2: Install Dependencies

Install all required npm packages:

```bash
npm install
```

This will install:
- TypeScript compiler
- VS Code extension API
- Webpack and loaders
- Mermaid.js for diagram rendering
- fast-xml-parser for parsing Salesforce metadata

#### Step 3: Compile the Extension

Compile TypeScript to JavaScript:

```bash
npm run compile
```

This creates the `out/` directory with compiled JavaScript files.

#### Step 4: Open the Extension in VS Code

```bash
code .
```

This opens the extension project in VS Code.

#### Step 5: Run the Extension in Development Mode

There are two ways to run the extension:

##### Option A: Using F5 (Recommended)

1. Press `F5` in VS Code
2. This launches the **Extension Development Host** (a new VS Code window)
3. The extension is now active in this new window

##### Option B: Using Run and Debug Panel

1. Open the "Run and Debug" panel (`Cmd+Shift+D` on Mac, `Ctrl+Shift+D` on Windows/Linux)
2. Select one of the launch configurations:
   - **Run Extension (No Folder)**: Opens an empty window
   - **Run Extension (With Test Data)**: Opens with test data (if available)
3. Click the green play button or press `F5`

#### Step 6: Test the Extension

In the Extension Development Host window:

1. **Open a Salesforce project** with `.object-meta.xml` files
2. **Click on any object file** (e.g., `Application__c.object-meta.xml`)
3. The preview panel should open automatically on the right side
4. You should see an ERD diagram with all objects and relationships

### Reloading Changes

After making code changes:

1. **Recompile**: Run `npm run compile` in the terminal (or use watch mode)
2. **Reload Extension**: In the Extension Development Host, press `Cmd+R` (Mac) or `Ctrl+R` (Windows/Linux)

### Watch Mode (Recommended for Development)

For automatic recompilation on file changes:

```bash
npm run watch
```

Keep this running in a terminal while developing. You'll still need to reload the Extension Development Host to see changes.

## Usage

### Automatic Preview

1. Open any Salesforce project with `.object-meta.xml` files
2. Click on any `.object-meta.xml` file (e.g., `Application__c.object-meta.xml`)
3. The **Metadata Visualizer** panel opens automatically on the right side
4. The diagram shows all objects with their relationships
5. The currently opened object is highlighted with a glowing pink effect

### Manual Preview

- Open Command Palette (`Cmd+Shift+P` on Mac / `Ctrl+Shift+P` on Windows/Linux)
- Type: `Salesforce Metadata: Show Visualizer`
- Press Enter

### Navigation

- **Switch Objects**: Click on different `.object-meta.xml` files to see them highlighted
- **Zoom**: The diagram auto-fits to the window size
- **Refresh**: Save any object file to refresh the entire diagram
- **Unsupported Files**: Opening non-object files shows a helpful message

## Development

### Build Commands

```bash
# Install dependencies
npm install

# Compile TypeScript to JavaScript
npm run compile

# Watch mode (auto-compile on changes)
npm run watch

# Production build (minified)
npm run package
```

### Available Launch Configurations

In `.vscode/launch.json`:

1. **Run Extension (No Folder)**: 
   - Launches with an empty window
   - Use for clean testing

2. **Run Extension (With Test Data)**: 
   - Opens the `_test-data-backup` folder
   - Use for quick testing with sample objects

### Testing Workflow

1. Open the extension project in VS Code
2. Make your code changes
3. Run `npm run compile` (or have `npm run watch` running)
4. Press `F5` to launch Extension Development Host
5. Test your changes
6. Reload with `Cmd+R` / `Ctrl+R` to see updates
7. Check Developer Tools console for logs (`Help` > `Toggle Developer Tools`)

### Debugging

- **Set Breakpoints**: Click in the gutter next to line numbers in TypeScript files
- **Debug Console**: View logs and errors while debugging
- **Console Logs**: Use `console.log()` in your code to debug
- **Developer Tools**: In Extension Development Host, open `Help` > `Toggle Developer Tools`

### Adding New Metadata Types

The architecture makes it easy to add support for new metadata types:

1. Create a new panel class (e.g., `FlowPanel.ts`)
2. Add a method to `MetadataVisualizerPanel` (e.g., `showFlow()`)
3. Update `PreviewManager` to handle the new file type
4. Update `extension.ts` to detect the new file pattern

Example for Flows:
```typescript
// 1. Create FlowPanel.ts
export class FlowPanel {
  generateFlowView(flowData: FlowMetadata): string {
    // Generate HTML for flow diagram
  }
}

// 2. Add to MetadataVisualizerPanel
public showFlow(flowData: FlowMetadata): void {
  const html = this._flowPanel.generateFlowView(flowData);
  this._panel.webview.html = html;
}
```

## Troubleshooting

### Preview Doesn't Show

**Problem**: The preview panel doesn't open when clicking an object file.

**Solutions**:
- Ensure you have `.object-meta.xml` files in your workspace
- Check the file naming: `ObjectName__c.object-meta.xml`
- Try manual trigger: `Cmd+Shift+P` > `Salesforce Metadata: Show Visualizer`
- Check the Debug Console for errors

### Diagram is Empty

**Problem**: The panel opens but shows no objects.

**Solutions**:
- Verify object files contain `<fields>` with `<type>MasterDetail</type>` or `<type>Lookup</type>`
- Check that `<referenceTo>` elements are present
- Ensure XML files are well-formed (no syntax errors)
- Look for parsing errors in the Debug Console

### Objects Not Highlighted

**Problem**: Current object isn't highlighted when switching files.

**Solutions**:
- Filename must exactly match the object name (case-sensitive)
- Ensure file ends with `.object-meta.xml`
- Try closing and reopening the file

### Extension Not Loading

**Problem**: Extension doesn't activate in Extension Development Host.

**Solutions**:
- Run `npm run compile` to ensure code is compiled
- Check for TypeScript errors in the terminal
- Verify `package.json` activation events are correct
- Restart the Extension Development Host

### "Module Not Found" Errors

**Problem**: Import errors when running the extension.

**Solutions**:
- Run `npm install` to ensure all dependencies are installed
- Delete `node_modules` and run `npm install` again
- Check `package.json` for missing dependencies

## Requirements

- **VS Code**: 1.75.0 or higher
- **Node.js**: 18.x or higher
- **npm**: 9.x or higher
- **Salesforce Project**: With `.object-meta.xml` files

## Known Limitations

- Only visualizes relationships defined in local XML files (Master-Detail and Lookup)
- Does not connect to Salesforce org (works offline with local metadata)
- Standard Salesforce objects not included unless you have their XML files
- Currently supports only custom object metadata (`.object-meta.xml`)

## Future Enhancements

### Planned Features

- 🔮 **Flow Diagrams**: Visualize Salesforce Flow metadata
- 📋 **Validation Rules**: Display validation rule dependencies
- 🔐 **Permission Sets**: Show permission set relationships
- 📊 **Export Options**: Export diagrams as PNG/SVG
- 🔍 **Search & Filter**: Find specific objects quickly
- 🎨 **Custom Themes**: Choose different color schemes
- 📝 **Field Details**: Show field information on hover
- 🔗 **Clickable Entities**: Navigate between related objects

### Extensibility

The architecture is designed to support these future metadata types:
- Flows (`.flow-meta.xml`)
- Validation Rules (`.validationRule-meta.xml`)
- Apex Classes (`.cls`)
- Permission Sets (`.permissionset-meta.xml`)
- And more!

## Contributing

Contributions are welcome! To contribute:

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

MIT License - Feel free to use and modify as needed.

## Support

For issues, questions, or feature requests:
- Open an issue on the repository
- Check the Troubleshooting section above
- Review the Debug Console for error messages

## Author

Built for Salesforce developers who want to visualize their metadata instantly!

---

**Enjoy visualizing your Salesforce metadata! 🚀**
