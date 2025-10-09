# Custom Editors Developer Guide

## Table of Contents
- [Overview](#overview)
- [What are Custom Editors?](#what-are-custom-editors)
- [Architecture](#architecture)
- [Current Implementation](#current-implementation)
- [Step-by-Step: Adding a New Custom Editor](#step-by-step-adding-a-new-custom-editor)
- [Code Examples](#code-examples)
- [Best Practices](#best-practices)
- [Testing](#testing)
- [Troubleshooting](#troubleshooting)

---

## Overview

This guide helps developers extend the Salesforce Metadata Visualizer to support additional metadata types using VS Code's Custom Editors API. Custom editors replace the default text editor with rich, interactive visualizations.

### Why Custom Editors?

**Before Custom Editors:**
- User opens `Account.object-meta.xml`
- VS Code shows raw XML in text editor
- Side panel shows visualization

**With Custom Editors:**
- User opens `Account.object-meta.xml`
- VS Code **replaces** the text editor with ERD visualization
- Cleaner interface, no split view needed
- User can toggle back to XML with "Open as XML" button

### Benefits

1. **Better UX**: Primary view is the visualization, not XML
2. **More Screen Space**: No split view by default
3. **Extensible**: Easy to add support for new metadata types
4. **Future-Ready**: Foundation for in-place editing (undo/redo, save)
5. **Native Integration**: Uses VS Code's built-in API

---

## What are Custom Editors?

Custom editors are VS Code's mechanism for replacing the default text editor with custom UI. They're used by:
- Image viewers (show image instead of binary)
- Jupyter notebooks (interactive cells instead of JSON)
- Our extension (ERD instead of XML)

### Key Concepts

**Custom Document**: Represents the file being edited
- Read-only editors: `CustomReadonlyEditorProvider<CustomDocument>`
- Editable editors: `CustomEditorProvider<CustomDocument>` (future)

**Webview Panel**: The UI container
- HTML/CSS/JavaScript rendered in isolated iframe
- Communicates with extension via message passing

**View Type**: Unique identifier for each editor
- Example: `salesforce.objectMetaXml`
- Registered in `package.json` and extension code

---

## Architecture

### Component Overview

```
src/customEditors/
├── README.md (this file)
├── index.ts (exports)
├── base/
│   └── BaseReadonlyCustomEditorProvider.ts (shared framework)
└── ObjectMetaXmlEditorProvider.ts (concrete implementation)
```

### BaseReadonlyCustomEditorProvider

The abstract base class that handles common functionality:

```typescript
abstract class BaseReadonlyCustomEditorProvider<TModel> {
  abstract viewType: string;        // e.g., "salesforce.objectMetaXml"
  abstract filenameGlob: string;    // e.g., "**/*.object-meta.xml"
  
  // Implement these two methods:
  abstract parse(uri: Uri): Promise<TModel | null>;
  abstract render(model: TModel | null, webview: Webview): string;
  
  // These are handled by the base class:
  openCustomDocument(uri: Uri): Promise<CustomDocument>
  resolveCustomEditor(document: CustomDocument, panel: WebviewPanel): Promise<void>
}
```

**What the base class provides:**
- ✅ Document lifecycle management
- ✅ File system watching (auto-refresh on changes)
- ✅ Debounced re-rendering (300ms)
- ✅ Error handling and display
- ✅ Webview configuration
- ✅ Cleanup on dispose

**What you need to provide:**
- 🎯 `viewType`: Unique editor ID
- 🎯 `filenameGlob`: File pattern to watch
- 🎯 `parse()`: Convert file to typed model
- 🎯 `render()`: Generate HTML from model

---

## Current Implementation

### ObjectMetaXmlEditorProvider

Location: `src/customEditors/ObjectMetaXmlEditorProvider.ts`

This is a complete reference implementation that demonstrates:
- Extending `BaseReadonlyCustomEditorProvider<SalesforceObject>`
- Parsing metadata files with existing parsers
- Rendering with existing visualization components
- Workspace-wide file discovery
- Error handling and empty states

**Key features:**
- Parses the current object file
- Discovers all object files in workspace
- Generates ERD showing all objects with relationships
- Highlights the current object
- Auto-refreshes when any object file changes

**Code structure:**
```typescript
export class ObjectMetaXmlEditorProvider 
  extends BaseReadonlyCustomEditorProvider<SalesforceObject> {
  
  viewType = 'salesforce.objectMetaXml';
  filenameGlob = '**/*.object-meta.xml';

  protected async parse(uri: Uri): Promise<SalesforceObject | null> {
    return this.objectParser.parseObjectFile(uri.fsPath);
  }

  protected render(model: SalesforceObject | null, webview: Webview): string {
    // Find all objects, generate ERD
    return this.erdPanel.generateERDView(allObjects, model.name);
  }
}
```

---

## Step-by-Step: Adding a New Custom Editor

Let's walk through adding a custom editor for Flow metadata (`.flow-meta.xml`).

### Step 1: Create the Provider Class

Create `src/customEditors/FlowMetaXmlEditorProvider.ts`:

```typescript
import * as vscode from 'vscode';
import { BaseReadonlyCustomEditorProvider } from './base/BaseReadonlyCustomEditorProvider';
import { FlowParser, FlowMetadata } from '../parser/FlowParser';
import { FlowDiagramGenerator } from '../preview/FlowDiagramGenerator';

/**
 * Custom editor provider for Salesforce Flow metadata files (*.flow-meta.xml).
 * 
 * Replaces the default text editor with an interactive flowchart visualization.
 */
export class FlowMetaXmlEditorProvider extends BaseReadonlyCustomEditorProvider<FlowMetadata> {
  
  public static readonly viewType = 'salesforce.flowMetaXml';
  public readonly viewType = FlowMetaXmlEditorProvider.viewType;
  public readonly filenameGlob = '**/*.flow-meta.xml';

  private readonly flowParser: FlowParser;
  private readonly flowGenerator: FlowDiagramGenerator;

  constructor(context: vscode.ExtensionContext) {
    super(context);
    this.flowParser = new FlowParser();
    this.flowGenerator = new FlowDiagramGenerator();
  }

  protected async parse(uri: vscode.Uri): Promise<FlowMetadata | null> {
    try {
      const content = await vscode.workspace.fs.readFile(uri);
      return await this.flowParser.parseFlow(content.toString());
    } catch (error) {
      console.error(`Failed to parse flow file ${uri.fsPath}:`, error);
      return null;
    }
  }

  protected render(model: FlowMetadata | null, webview: vscode.Webview): string {
    if (!model) {
      return this.renderEmptyState();
    }

    try {
      return this.flowGenerator.generateFlowDiagram(model);
    } catch (error) {
      console.error('Error rendering flow diagram:', error);
      return this.renderError('Failed to generate flow visualization', error);
    }
  }

  private renderEmptyState(): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>No Flow Data</title>
        <style>
          body {
            font-family: var(--vscode-font-family);
            color: var(--vscode-foreground);
            background-color: var(--vscode-editor-background);
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100vh;
            margin: 0;
          }
          .empty-state {
            text-align: center;
            max-width: 500px;
          }
          .icon { font-size: 64px; margin-bottom: 16px; opacity: 0.5; }
          h1 { color: var(--vscode-descriptionForeground); font-size: 24px; }
          p { color: var(--vscode-descriptionForeground); line-height: 1.6; }
        </style>
      </head>
      <body>
        <div class="empty-state">
          <div class="icon">⚡</div>
          <h1>Unable to Display Flow</h1>
          <p>The flow metadata file could not be parsed or is invalid.</p>
          <p>Please ensure the file is a valid <code>*.flow-meta.xml</code> file.</p>
        </div>
      </body>
      </html>
    `;
  }
}
```

### Step 2: Export from Index

Add to `src/customEditors/index.ts`:

```typescript
export { BaseReadonlyCustomEditorProvider } from './base/BaseReadonlyCustomEditorProvider';
export { ObjectMetaXmlEditorProvider } from './ObjectMetaXmlEditorProvider';
export { FlowMetaXmlEditorProvider } from './FlowMetaXmlEditorProvider'; // NEW
```

### Step 3: Register in Extension

Update `src/extension.ts`:

```typescript
import { ObjectMetaXmlEditorProvider, FlowMetaXmlEditorProvider } from './customEditors';

export function activate(context: vscode.ExtensionContext) {
  // ... existing code ...

  // Register Object custom editor
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(
      ObjectMetaXmlEditorProvider.viewType,
      new ObjectMetaXmlEditorProvider(context),
      {
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: true
      }
    )
  );

  // Register Flow custom editor (NEW)
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(
      FlowMetaXmlEditorProvider.viewType,
      new FlowMetaXmlEditorProvider(context),
      {
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: true
      }
    )
  );

  // Register "Open as XML" command (shared by all custom editors)
  context.subscriptions.push(
    vscode.commands.registerCommand('salesforce-metadata.openAsText', async () => {
      const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
      const uri: vscode.Uri | undefined = 
        (tab?.input as any)?.uri ?? vscode.window.activeTextEditor?.document?.uri;
      if (uri) {
        await vscode.commands.executeCommand('vscode.openWith', uri, 'default', { 
          preview: false 
        });
      }
    })
  );

  // Update side-panel logic to skip types with custom editors
  vscode.window.onDidChangeActiveTextEditor(async (editor) => {
    if (!editor) return;
    
    const fileName = editor.document.fileName;
    
    // Skip files handled by custom editors
    if (fileName.endsWith('.object-meta.xml')) return;  // Has custom editor
    if (fileName.endsWith('.flow-meta.xml')) return;    // Has custom editor (NEW)
    
    // Handle other types with side panel
    if (fileName.endsWith('.flexipage-meta.xml')) {
      // Show side panel for flexipages (no custom editor yet)
      await previewManager.showPreview(editor.document);
    }
  });
}
```

### Step 4: Update Package.json

Add the custom editor contribution to `package.json`:

```json
{
  "activationEvents": [
    "onCustomEditor:salesforce.objectMetaXml",
    "onCustomEditor:salesforce.flowMetaXml"
  ],
  "contributes": {
    "customEditors": [
      {
        "viewType": "salesforce.objectMetaXml",
        "displayName": "Salesforce Object Metadata Visualizer",
        "selector": [
          { "filenamePattern": "*.object-meta.xml" }
        ],
        "priority": "default"
      },
      {
        "viewType": "salesforce.flowMetaXml",
        "displayName": "Salesforce Flow Visualizer",
        "selector": [
          { "filenamePattern": "*.flow-meta.xml" }
        ],
        "priority": "default"
      }
    ],
    "commands": [
      {
        "command": "salesforce-metadata.openAsText",
        "title": "Open as XML",
        "category": "Salesforce"
      }
    ],
    "menus": {
      "editor/title": [
        {
          "command": "salesforce-metadata.openAsText",
          "when": "activeCustomEditorId == salesforce.objectMetaXml || activeCustomEditorId == salesforce.flowMetaXml",
          "group": "navigation@1"
        }
      ]
    }
  }
}
```

**Key points:**
- `viewType` must match the provider's `viewType` property
- `priority: "default"` makes this the default editor (vs text editor)
- `filenamePattern` determines which files use this editor
- `when` clause controls when "Open as XML" button appears

### Step 5: Test

1. Compile: `npm run compile`
2. Press `F5` to launch Extension Development Host
3. Open a `.flow-meta.xml` file
4. Should see flow visualization instead of XML
5. Click "Open as XML" button to toggle to text view
6. Use "Reopen With..." to switch back

---

## Code Examples

### Example: FlexiPage Custom Editor

```typescript
export class FlexipageMetaXmlEditorProvider 
  extends BaseReadonlyCustomEditorProvider<FlexipageMetadata> {
  
  public static readonly viewType = 'salesforce.flexipageMetaXml';
  public readonly viewType = FlexipageMetaXmlEditorProvider.viewType;
  public readonly filenameGlob = '**/*.flexipage-meta.xml';

  private readonly parser: FlexipageParser;
  private readonly generator: FlexipagePreviewGenerator;

  constructor(context: vscode.ExtensionContext) {
    super(context);
    this.parser = new FlexipageParser();
    this.generator = new FlexipagePreviewGenerator();
  }

  protected async parse(uri: vscode.Uri): Promise<FlexipageMetadata | null> {
    const content = await vscode.workspace.fs.readFile(uri);
    return this.parser.parseFlexipage(uri.fsPath, content.toString());
  }

  protected render(model: FlexipageMetadata | null, webview: vscode.Webview): string {
    if (!model) {
      return this.renderEmptyFlexipage();
    }
    return this.generator.generatePreview(model);
  }

  private renderEmptyFlexipage(): string {
    // Similar to ObjectMetaXmlEditorProvider empty state
  }
}
```

### Example: Using Webview Resources

If you need to load CSS/JS files from the extension:

```typescript
protected render(model: MyModel | null, webview: vscode.Webview): string {
  // Get URIs for local resources
  const styleUri = webview.asWebviewUri(
    vscode.Uri.joinPath(this.context.extensionUri, 'media', 'style.css')
  );
  const scriptUri = webview.asWebviewUri(
    vscode.Uri.joinPath(this.context.extensionUri, 'media', 'script.js')
  );

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <link rel="stylesheet" href="${styleUri}">
    </head>
    <body>
      <div id="app"></div>
      <script src="${scriptUri}"></script>
    </body>
    </html>
  `;
}
```

### Example: Webview Message Passing

For interactive features (click handlers, etc.):

```typescript
protected render(model: MyModel | null, webview: vscode.Webview): string {
  return `
    <!DOCTYPE html>
    <html>
    <body>
      <button onclick="handleClick('element123')">Click Me</button>
      <script>
        const vscode = acquireVsCodeApi();
        
        function handleClick(elementId) {
          vscode.postMessage({ type: 'elementClicked', elementId });
        }
        
        // Listen for messages from extension
        window.addEventListener('message', event => {
          const message = event.data;
          if (message.type === 'highlight') {
            document.getElementById(message.elementId).classList.add('highlight');
          }
        });
      </script>
    </body>
    </html>
  `;
}
```

Then in your provider class:

```typescript
async resolveCustomEditor(
  document: vscode.CustomDocument,
  webviewPanel: vscode.WebviewPanel
): Promise<void> {
  await super.resolveCustomEditor(document, webviewPanel);
  
  // Listen for messages from webview
  webviewPanel.webview.onDidReceiveMessage(message => {
    if (message.type === 'elementClicked') {
      console.log('User clicked element:', message.elementId);
      
      // Send message back to webview
      webviewPanel.webview.postMessage({
        type: 'highlight',
        elementId: message.elementId
      });
    }
  });
}
```

---

## Best Practices

### 1. Reuse Existing Parsers and Renderers

✅ **Do:** Use existing parser/renderer classes
```typescript
protected async parse(uri: vscode.Uri): Promise<FlowMetadata | null> {
  return this.flowParser.parseFlow(uri.fsPath); // Reuse existing parser
}

protected render(model: FlowMetadata | null, webview: vscode.Webview): string {
  return this.flowGenerator.generateFlowDiagram(model); // Reuse existing renderer
}
```

❌ **Don't:** Duplicate parsing/rendering logic

### 2. Handle Errors Gracefully

✅ **Do:** Provide helpful error messages
```typescript
protected async parse(uri: vscode.Uri): Promise<Model | null> {
  try {
    return await this.parser.parse(uri.fsPath);
  } catch (error) {
    console.error(`Failed to parse ${uri.fsPath}:`, error);
    return null; // render() will show empty state
  }
}
```

❌ **Don't:** Let errors crash the extension

### 3. Provide Empty States

✅ **Do:** Show helpful message when file can't be parsed
```typescript
protected render(model: Model | null, webview: vscode.Webview): string {
  if (!model) {
    return this.renderEmptyState(); // Custom empty state
  }
  // ... normal rendering
}
```

### 4. Use the Base Class Error Renderer

✅ **Do:** Call `this.renderError()` for exceptions
```typescript
try {
  return this.generator.generate(model);
} catch (error) {
  return this.renderError('Failed to generate visualization', error);
}
```

### 5. Keep viewType and filenameGlob Consistent

✅ **Do:**
- `viewType`: `salesforce.flowMetaXml` (camelCase, descriptive)
- `filenameGlob`: `**/*.flow-meta.xml` (matches metadata type)

### 6. Set WebviewOptions Appropriately

```typescript
vscode.window.registerCustomEditorProvider(
  MyProvider.viewType,
  new MyProvider(context),
  {
    webviewOptions: {
      retainContextWhenHidden: true  // Preserves state when tab is hidden
    },
    supportsMultipleEditorsPerDocument: true  // Allow text editor + custom editor
  }
)
```

### 7. Suppress Side Panel for Custom Editor Types

When you add a custom editor, update the side-panel logic in `extension.ts` to skip those files:

```typescript
vscode.window.onDidChangeActiveTextEditor(async (editor) => {
  if (!editor) return;
  
  const fileName = editor.document.fileName;
  
  // Skip files with custom editors
  if (fileName.endsWith('.object-meta.xml')) return;
  if (fileName.endsWith('.flow-meta.xml')) return;
  
  // Show side panel for other types
  await previewManager.showPreview(editor.document);
});
```

---

## Testing

### Manual Testing Checklist

For each new custom editor, verify:

- [ ] **File Open**: Opening the file shows visualization (not XML)
- [ ] **Initial Render**: Visualization displays correctly
- [ ] **Error Handling**: Invalid/corrupt files show error message
- [ ] **Empty State**: Missing/unparseable content shows empty state
- [ ] **File Watcher**: Changing the file (externally or via LLM) triggers re-render
- [ ] **Related Files**: Changing related files triggers re-render (e.g., other objects for ERD)
- [ ] **"Open as XML" Button**: Toolbar button appears and switches to text editor
- [ ] **"Reopen With"**: Can reopen with custom editor from text editor
- [ ] **Multiple Editors**: Can have both text editor and custom editor open simultaneously
- [ ] **Tab Switching**: Switching between tabs shows correct visualization
- [ ] **Dispose**: Closing tab doesn't cause memory leaks or errors
- [ ] **Performance**: Large workspaces don't cause slowdowns

### Test Scenarios

**Scenario 1: Basic Workflow**
1. Open `.flow-meta.xml` → sees flow diagram
2. Click "Open as XML" → sees XML
3. Right-click file → "Reopen With..." → "Salesforce Flow Visualizer" → sees diagram again

**Scenario 2: Live Updates**
1. Open `.flow-meta.xml` in custom editor
2. In another editor, modify the XML and save
3. Custom editor should refresh automatically (within 300ms)

**Scenario 3: Error Handling**
1. Open corrupt `.flow-meta.xml`
2. Should see error message (not blank screen)
3. Fix the file and save
4. Should show proper visualization

**Scenario 4: Multi-File Context**
1. Open `Account.object-meta.xml` → sees ERD with all objects
2. Create new `MyObject__c.object-meta.xml`
3. ERD should update to include new object

---

## Troubleshooting

### Custom Editor Doesn't Appear

**Problem**: Opening file still shows XML text editor

**Solutions**:
1. Check `package.json` has correct `customEditors` contribution
2. Verify `viewType` matches between provider and `package.json`
3. Ensure `filenamePattern` matches your file
4. Check activation events include `onCustomEditor:<viewType>`
5. Reload extension (`Cmd+R` / `Ctrl+R` in Extension Development Host)
6. Check for registration errors in Debug Console

### "Open as XML" Button Missing

**Problem**: Toolbar button doesn't appear

**Solutions**:
1. Check `menus.editor/title` contribution in `package.json`
2. Verify `when` clause includes your `viewType`:
   ```json
   "when": "activeCustomEditorId == salesforce.flowMetaXml"
   ```
3. Ensure command is registered in extension code

### Webview Shows Blank/White Screen

**Problem**: Custom editor opens but shows nothing

**Solutions**:
1. Check Developer Tools console (Help → Toggle Developer Tools)
2. Verify `render()` returns valid HTML
3. Check for CSP violations in console
4. Test with simple HTML first:
   ```typescript
   protected render(...): string {
     return '<html><body><h1>Test</h1></body></html>';
   }
   ```
5. Ensure `parse()` isn't throwing unhandled exceptions

### File Watcher Not Triggering

**Problem**: Changes to files don't trigger re-render

**Solutions**:
1. Check `filenameGlob` pattern is correct
2. Verify file watcher is created in `resolveCustomEditor()`
3. Check `BaseReadonlyCustomEditorProvider` is calling `super.resolveCustomEditor()`
4. Look for watcher disposal issues
5. Test with simple file change (add a comment to XML)

### Custom Editor Not Using Latest Code

**Problem**: Changes to provider code don't take effect

**Solutions**:
1. Run `npm run compile` to recompile TypeScript
2. Reload extension (`Cmd+R` / `Ctrl+R`)
3. Check for compilation errors: `npm run compile`
4. Restart Extension Development Host if reload doesn't work

### Multiple Editors Conflict

**Problem**: Custom editor and side panel both appear

**Solutions**:
1. Update `extension.ts` to skip files with custom editors:
   ```typescript
   if (fileName.endsWith('.flow-meta.xml')) return; // Skip
   ```
2. Check `onDidChangeActiveTextEditor` and `onDidSaveTextDocument` handlers
3. Remove side-panel logic for that metadata type

---

## Reference: Metadata Types to Implement

Potential custom editors for future implementation:

| Metadata Type | File Pattern | Parser | Renderer | Notes |
|---------------|--------------|--------|----------|-------|
| ✅ Objects | `*.object-meta.xml` | `ObjectParser` | `ERDPanel` | **Implemented** |
| Flows | `*.flow-meta.xml` | `FlowParser` | `FlowDiagramGenerator` | Good candidate |
| FlexiPages | `*.flexipage-meta.xml` | `FlexipageParser` | `FlexipagePreviewGenerator` | Layout preview |
| Permission Sets | `*.permissionset-meta.xml` | New parser | New renderer | Table of permissions |
| Profiles | `*.profile-meta.xml` | New parser | New renderer | Similar to permission sets |
| Custom Apps | `*.app-meta.xml` | New parser | New renderer | App structure diagram |
| Validation Rules | Part of object XML | Extend `ObjectParser` | New renderer | Rule flow diagram |
| Approval Processes | `*.approvalProcess-meta.xml` | New parser | New renderer | Process flow diagram |
| Workflow Rules | `*.workflow-meta.xml` | New parser | New renderer | Workflow visualization |

---

## Future: Editable Custom Editors

The current implementation uses `CustomReadonlyEditorProvider` for visualization-only editors. For in-place editing (add/edit/delete fields, flow elements, etc.), you'll need to:

1. **Extend `CustomEditorProvider` instead** (not readonly)
2. **Implement `onDidChangeCustomDocument`** for undo/redo support
3. **Implement `saveCustomDocument`** to persist changes
4. **Use `CustomDocumentEditEvent`** for granular change tracking
5. **Integrate with the editing framework** (`EditorRegistry`, mutations, validation)

See `src/editing/EDITING-README.md` for details on the editing framework.

---

## Questions or Issues?

- **Example Implementation**: `src/customEditors/ObjectMetaXmlEditorProvider.ts`
- **Base Class**: `src/customEditors/base/BaseReadonlyCustomEditorProvider.ts`
- **Extension Integration**: `src/extension.ts`
- **VS Code Docs**: [Custom Editor API Guide](https://code.visualstudio.com/api/extension-guides/custom-editors)

---

**Happy coding! 🚀**

