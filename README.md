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
<img width="1728" alt="Hemant-ScreenShot 2025-10-04 at 12 39 21 PM" src="https://git.soma.salesforce.com/hsinghbisht/salesforce-metadata-visualizer/assets/12837/ab0eb7a5-aac9-4b17-9d9f-38721fea21c9">
<img width="1728" alt="Hemant-ScreenShot 2025-10-04 at 12 39 33 PM" src="https://git.soma.salesforce.com/hsinghbisht/salesforce-metadata-visualizer/assets/12837/32a1bb7b-aeec-4497-8c40-92d17d14830e">
<img width="1720" alt="Hemant-ScreenShot 2025-10-04 at 11 44 03 AM" src="https://git.soma.salesforce.com/hsinghbisht/salesforce-metadata-visualizer/assets/12837/93234d24-b669-471f-befe-8e2a34adcb77">
<img width="1723" alt="Hemant-ScreenShot 2025-10-04 at 11 44 23 AM" src="https://git.soma.salesforce.com/hsinghbisht/salesforce-metadata-visualizer/assets/12837/7eb609ff-c4dd-4404-8fe3-4803f40eeb46">
<img width="1727" alt="Hemant-ScreenShot 2025-10-04 at 11 45 01 AM" src="https://git.soma.salesforce.com/hsinghbisht/salesforce-metadata-visualizer/assets/12837/e173c81a-79c9-47c9-a459-ed6d833d6982">
<img width="1724" alt="Hemant-ScreenShot 2025-10-04 at 11 46 24 AM" src="https://git.soma.salesforce.com/hsinghbisht/salesforce-metadata-visualizer/assets/12837/924f7175-d9d4-4d97-bebf-3f947c7c87a8">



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

---

**Enjoy visualizing your Salesforce metadata! 🚀**
