# Integration Approaches: How to Use Metadata Visualizer

## Two Different Integration Patterns

### 🔗 Option 1: Extension-to-Extension (Recommended for Einstein GPT)

**Status:** ✅ **This is what Einstein GPT will use**

Two separate VS Code extensions that communicate via:

- VS Code Extension API
- Command execution
- Webview sharing
- Optional API export

**See:** `EXTENSION_INTEGRATION_DESIGN.md`

### 📦 Option 2: Library Consumption (For Other Use Cases)

Bundle the framework as a dependency and use it programmatically.

**Use when:** Building a new extension that needs visualization embedded deeply

**See:** `INTEGRATION_GUIDE.md`

---

## Quick Comparison

| Aspect         | Extension-to-Extension                 | Library Consumption                 |
| -------------- | -------------------------------------- | ----------------------------------- |
| **Setup**      | Install both extensions                | Add npm dependency                  |
| **Coupling**   | Loose (extensions independent)         | Tight (code bundled)                |
| **Code Size**  | Small (no duplication)                 | Larger (includes framework)         |
| **Updates**    | User updates extensions                | Must rebuild/republish              |
| **UI Control** | Use Visualizer's UI                    | Full UI customization               |
| **Best For**   | Einstein GPT, lightweight integrations | Deep integrations, custom workflows |

---

## Einstein GPT Integration (Extension-to-Extension)

### Architecture

```
┌──────────────────────────────────────┐
│  Einstein GPT Extension              │
│                                      │
│  [📊 Show Diagram Button]           │
│          │                           │
│          │ vscode.commands.execute   │
│          │ Command                   │
│          ▼                           │
└──────────│───────────────────────────┘
           │
           │  VS Code Extension API
           │
┌──────────▼───────────────────────────┐
│  Visualizer Extension                │
│                                      │
│  • Receives command                  │
│  • Generates diagram                 │
│  • Shows in panel                    │
│  • Returns result (optional)         │
└──────────────────────────────────────┘
```

### Implementation Steps

**1. Einstein GPT: Detect Visualizer**

```typescript
const visualizer = vscode.extensions.getExtension(
  'salesforce.salesforce-metadata-visualizer-vscode'
);

if (visualizer && !visualizer.isActive) {
  await visualizer.activate();
}
```

**2. Einstein GPT: Add Button**

```html
<button onclick="showDiagram('Account.object')">📊 Show Diagram</button>
```

**3. Einstein GPT: Execute Command**

```typescript
await vscode.commands.executeCommand(
  'salesforce-metadata.visualizeFile',
  'Account.object-meta.xml',
  { source: 'einstein-chat' }
);
```

**4. Visualizer: Handle Command**

```typescript
vscode.commands.registerCommand('salesforce-metadata.visualizeFile', async (filePath, options) => {
  const result = await engine.visualize(filePath);
  await showInPanel(result);
  return result; // Return to caller if needed
});
```

### Benefits

✅ **No Code Duplication** - Einstein doesn't bundle visualizer code
✅ **Independent Updates** - Each extension updates separately
✅ **User Control** - Users can install/uninstall independently
✅ **Lightweight** - Einstein extension stays small
✅ **Standard Pattern** - Uses VS Code's extension communication

### Drawbacks

⚠️ **Dependency** - Requires both extensions installed
⚠️ **Less Control** - Can't customize Visualizer's UI deeply
⚠️ **Coordination** - Need to handle both extensions' lifecycles

---

## Library Consumption (For Other Extensions)

### Architecture

```
┌──────────────────────────────────────┐
│  Your Extension                      │
│                                      │
│  ┌────────────────────────────────┐ │
│  │  Visualizer Framework          │ │
│  │  (bundled as dependency)       │ │
│  │                                │ │
│  │  • PluginManager               │ │
│  │  • VisualizationEngine         │ │
│  │  • Platform Adapters           │ │
│  └────────────────────────────────┘ │
│                                      │
│  Your Custom UI                      │
└──────────────────────────────────────┘
```

### Implementation Steps

**1. Add Dependency**

```json
{
  "dependencies": {
    "salesforce-metadata-visualizer": "^1.0.0",
    "salesforce-metadata-visualizer-plugins": "^1.0.0"
  }
}
```

**2. Initialize Framework**

```typescript
import { PluginManager, VisualizationEngine } from 'salesforce-metadata-visualizer';

const platformContext = new MyPlatformContext(context);
const pluginManager = new PluginManager(platformContext);
const engine = new VisualizationEngine(platformContext, pluginManager);

await pluginManager.loadPlugins();
```

**3. Use Programmatically**

```typescript
const result = await engine.visualize('Account.object-meta.xml');
showInMyCustomUI(result.html);
```

### Benefits

✅ **Full Control** - Customize everything
✅ **No External Dependencies** - Self-contained
✅ **Custom UI** - Build your own visualization UI
✅ **Direct API** - No command indirection

### Drawbacks

⚠️ **Code Duplication** - Multiple extensions bundle same code
⚠️ **Larger Bundle** - Your extension includes framework
⚠️ **Manual Updates** - Must rebuild to update framework
⚠️ **More Complex** - Need to implement platform adapters

---

## Decision Matrix

### Use Extension-to-Extension When:

- ✅ Your extension primarily **triggers** visualizations
- ✅ You want the **standard Visualizer UI**
- ✅ You want to keep your extension **lightweight**
- ✅ You're okay with users installing **two extensions**
- ✅ You need **loose coupling** between features

**Examples:**

- Einstein GPT (AI chat triggers diagrams)
- Testing extensions (visualize test coverage on objects)
- Code review tools (show metadata changes visually)

### Use Library Consumption When:

- ✅ You need **deep customization** of visualization
- ✅ You're building a **completely different UI**
- ✅ You want **programmatic control** over every detail
- ✅ Your extension should work **standalone**
- ✅ You need to **modify visualization behavior**

**Examples:**

- Custom metadata browsers
- Salesforce-specific IDEs
- Metadata diff/merge tools
- Custom documentation generators

---

## Hybrid Approach (Advanced)

Can use both patterns:

```typescript
// Check if standalone visualizer is available
const hasStandaloneVisualizer = vscode.extensions.getExtension(
  'salesforce.salesforce-metadata-visualizer-vscode'
);

if (hasStandaloneVisualizer) {
  // Use extension-to-extension
  await vscode.commands.executeCommand('salesforce-metadata.visualizeFile', filePath);
} else {
  // Fall back to bundled framework
  const result = await myBundledEngine.visualize(filePath);
  showInMyUI(result);
}
```

---

## Einstein GPT Implementation Checklist

### Phase 1: Basic Integration (Week 1)

**Einstein GPT:**

- [ ] Add visualizer detection on activation
- [ ] Add "Show Diagram" button in chat webview
- [ ] Implement button click handler
- [ ] Execute visualizer commands
- [ ] Handle case when visualizer not installed

**Visualizer:**

- [ ] Ensure public commands are properly exposed
- [ ] Add Einstein detection
- [ ] Set context flags when Einstein is active
- [ ] Test command execution from external extension

### Phase 2: UI Integration (Week 2)

**Einstein GPT:**

- [ ] Show visualizer panels when Einstein is active
- [ ] Embed diagrams in Einstein chat (optional)
- [ ] Add diagram loading indicators
- [ ] Handle errors gracefully

**Visualizer:**

- [ ] Add Einstein-specific view containers
- [ ] Show panels when Einstein is detected
- [ ] Coordinate panel visibility
- [ ] Add Einstein branding (optional)

### Phase 3: Advanced Features (Week 3)

**Einstein GPT:**

- [ ] Use visualizer API for AI context
- [ ] Add "Explain with Diagram" feature
- [ ] Cache visualization results
- [ ] Add settings for integration

**Visualizer:**

- [ ] Export typed API from `activate()`
- [ ] Add event emitters for visualization complete
- [ ] Document API for consumers
- [ ] Add telemetry for Einstein usage

---

## Commands to Expose (Visualizer)

Required public commands for Einstein GPT integration:

```typescript
// Core commands
'salesforce-metadata.visualizeFile'; // Visualize any file
'salesforce-metadata.showVisualizer'; // Show visualizer panel
'salesforce-metadata.canVisualize'; // Check if file is supported

// Einstein-specific (optional)
'salesforce-metadata.showInEinsteinContext'; // Einstein-branded panel
'salesforce-metadata.explainWithDiagram'; // For AI features
'salesforce-metadata.getVisualizationData'; // Get raw data
```

---

## Testing Integration

### Unit Tests (Einstein GPT)

```typescript
describe('Visualizer Integration', () => {
  it('should detect visualizer extension', async () => {
    const ext = vscode.extensions.getExtension('...');
    expect(ext).toBeDefined();
  });

  it('should execute visualize command', async () => {
    const result = await vscode.commands.executeCommand(
      'salesforce-metadata.visualizeFile',
      'test.object-meta.xml'
    );
    expect(result).toBeDefined();
  });
});
```

### Integration Tests

```typescript
describe('Einstein + Visualizer Integration', () => {
  it('should show diagram when button clicked', async () => {
    // Activate both extensions
    await einsteinExt.activate();
    await visualizerExt.activate();

    // Simulate button click
    await clickDiagramButton('Account.object-meta.xml');

    // Verify panel opened
    const panel = getVisualizerPanel();
    expect(panel.visible).toBe(true);
  });
});
```

---

## Documentation

### For Einstein Team

📄 **Read:** `EXTENSION_INTEGRATION_DESIGN.md`

- Complete implementation guide
- Code examples
- Command reference
- Webview integration patterns

### For Other Extension Developers

📄 **Read:** `INTEGRATION_GUIDE.md`

- Library consumption guide
- Platform adapter implementation
- Custom plugin development
- API reference

---

## Support

**Questions about integration?**

- Einstein GPT integration → See `EXTENSION_INTEGRATION_DESIGN.md`
- Library consumption → See `INTEGRATION_GUIDE.md`
- General questions → Check `README.md`

**Need help?**

- File issues in the repository
- Contact the Visualizer team
- Check example implementations in `packages/vscode-extension/`

---

## Summary

🎯 **For Einstein GPT Team:**
Use **Extension-to-Extension** pattern (`EXTENSION_INTEGRATION_DESIGN.md`)

- Lightweight
- Standard VS Code pattern
- Clean separation of concerns

🎯 **For Other Teams:**
Evaluate your needs and choose:

- **Extension-to-Extension** for simple triggering
- **Library Consumption** for deep customization

Both patterns are fully supported and documented! 🚀
