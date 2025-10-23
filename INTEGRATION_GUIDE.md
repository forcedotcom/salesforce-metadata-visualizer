# Integration Guide: Using Salesforce Metadata Visualizer in Other Extensions

## Overview

The **Salesforce Metadata Visualizer** is a platform-agnostic framework that can be consumed by other VS Code extensions (like `salesforcedx-vscode-einstein-gpt`) to add metadata visualization capabilities.

### Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Your Extension (e.g., Einstein GPT)                        │
│  ┌───────────────────────────────────────────────────────┐ │
│  │  Your Extension Code                                   │ │
│  │  - Commands, UI, Features                             │ │
│  └───────────────┬───────────────────────────────────────┘ │
│                  │ Uses                                      │
│  ┌───────────────▼───────────────────────────────────────┐ │
│  │  Visualizer Framework (imported as library)           │ │
│  │  - PluginManager                                      │ │
│  │  - VisualizationEngine                                │ │
│  │  - Platform Adapters (you provide)                    │ │
│  └───────────────┬───────────────────────────────────────┘ │
│                  │ Uses                                      │
│  ┌───────────────▼───────────────────────────────────────┐ │
│  │  Visualizer Plugins                                   │ │
│  │  - Object ERD Plugin                                  │ │
│  │  - Flow Diagram Plugin                                │ │
│  │  - FlexiPage Plugin                                   │ │
│  └───────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

---

## Integration Options

### Option 1: Full Integration (Recommended)

Import the framework as a dependency and initialize it in your extension.

**Best for:** Extensions that want full visualization capabilities with custom UI/UX

### Option 2: Shared Extension

Use the standalone `salesforce-metadata-visualizer-vscode` extension as a peer dependency.

**Best for:** Extensions that want visualization features without bundling the code

### Option 3: Programmatic API

Call visualization APIs programmatically when needed.

**Best for:** Extensions that need on-demand visualization (e.g., AI assistant providing diagrams)

---

## Option 1: Full Integration (Detailed)

### Step 1: Add Dependencies

**In your `package.json`:**

```json
{
  "dependencies": {
    "salesforce-metadata-visualizer": "^1.0.0",
    "salesforce-metadata-visualizer-plugins": "^1.0.0"
  }
}
```

### Step 2: Create Platform Context

The framework is platform-agnostic. You need to provide platform-specific implementations:

```typescript
// src/visualizer/EinsteinPlatformContext.ts
import * as vscode from 'vscode';
import {
  IPlatformContext,
  PlatformType,
  ILogger,
  IFileSystem,
  IConfigStore,
  IUIRenderer,
  IPluginProvider,
} from 'salesforce-metadata-visualizer';

export class EinsteinPlatformContext implements IPlatformContext {
  public readonly platformType = PlatformType.VSCode;
  public readonly fileSystem: IFileSystem;
  public readonly logger: ILogger;
  public readonly config: IConfigStore;
  public readonly ui: IUIRenderer;
  public readonly pluginProvider: IPluginProvider;
  public readonly storagePath: string;
  public readonly globalStoragePath: string;
  public readonly version: string;
  public readonly platformData: Record<string, unknown>;

  constructor(private context: vscode.ExtensionContext) {
    // Initialize implementations
    this.fileSystem = new VSCodeFileSystem();
    this.logger = new EinsteinLogger(); // Your custom logger
    this.config = new VSCodeConfigStore();
    this.ui = new EinsteinUIRenderer(); // Your custom UI
    this.pluginProvider = new EinsteinPluginProvider(); // Your custom provider

    this.storagePath = context.storageUri?.fsPath ?? '';
    this.globalStoragePath = context.globalStorageUri.fsPath;
    this.version = context.extension.packageJSON.version;
    this.platformData = {
      extensionContext: context,
      extensionUri: context.extensionUri,
    };
  }

  dispose(): void {
    // Cleanup
  }
}
```

**Or, use the provided VS Code adapter:**

```typescript
import { VSCodePlatformContext } from 'salesforce-metadata-visualizer/adapters/vscode';

const platformContext = new VSCodePlatformContext({
  extensionContext: context,
  debug: false,
});
```

### Step 3: Initialize Framework

```typescript
// src/visualizer/initializeVisualizer.ts
import * as vscode from 'vscode';
import { PluginManager, VisualizationEngine } from 'salesforce-metadata-visualizer';
import { EinsteinPlatformContext } from './EinsteinPlatformContext';

export interface VisualizerContext {
  engine: VisualizationEngine;
  pluginManager: PluginManager;
  pluginCount: number;
}

export async function initializeVisualizer(
  context: vscode.ExtensionContext
): Promise<VisualizerContext> {
  // 1. Create platform context
  const platformContext = new EinsteinPlatformContext(context);

  // 2. Initialize framework components
  const pluginManager = new PluginManager(platformContext);
  const engine = new VisualizationEngine(platformContext, pluginManager);

  // 3. Load plugins
  const pluginCount = await pluginManager.loadPlugins();

  platformContext.logger.info(`Loaded ${pluginCount} visualizer plugin(s)`);

  return {
    engine,
    pluginManager,
    pluginCount,
  };
}
```

### Step 4: Use in Your Extension

```typescript
// extension.ts
import * as vscode from 'vscode';
import { initializeVisualizer, VisualizerContext } from './visualizer/initializeVisualizer';

let visualizerContext: VisualizerContext;

export async function activate(context: vscode.ExtensionContext) {
  // Initialize your extension
  console.log('Einstein GPT activating...');

  // Initialize visualizer framework
  try {
    visualizerContext = await initializeVisualizer(context);
    console.log(`✅ Visualizer initialized with ${visualizerContext.pluginCount} plugins`);
  } catch (error) {
    console.error('Failed to initialize visualizer:', error);
  }

  // Register commands that use visualization
  context.subscriptions.push(
    vscode.commands.registerCommand('einstein.visualizeMetadata', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        return;
      }

      const result = await visualizerContext.engine.visualize(editor.document.uri.fsPath, {
        /* options */
      });

      if (result.success) {
        // Show result in your UI
        showVisualizationInEinsteinPanel(result.html);
      }
    })
  );

  // Or integrate with your AI features
  context.subscriptions.push(
    vscode.commands.registerCommand('einstein.explainWithDiagram', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        return;
      }

      // Generate diagram
      const diagram = await visualizerContext.engine.visualize(editor.document.uri.fsPath);

      // Use in AI context
      const explanation = await getAIExplanation(editor.document.getText(), diagram.html);

      showInChat(explanation);
    })
  );
}

export function deactivate() {
  visualizerContext?.engine?.dispose();
}
```

---

## Use Cases for Einstein GPT

### 1. **AI-Assisted Diagram Generation**

```typescript
// User asks: "Show me the ERD for this object"
async function handleERDRequest(filePath: string) {
  const result = await visualizerContext.engine.visualize(filePath, {
    format: 'html', // or 'mermaid', 'json'
  });

  // Show in Einstein chat panel
  appendToChat({
    type: 'diagram',
    content: result.html,
    title: 'Object ERD',
  });
}
```

### 2. **Context-Aware Metadata Understanding**

```typescript
// Enhance AI prompts with metadata structure
async function enhancePromptWithMetadata(prompt: string, filePath: string) {
  const result = await visualizerContext.engine.visualize(filePath, {
    format: 'json',
  });

  // Parse metadata structure
  const metadata = result.data;

  // Enhance AI context
  const enhancedPrompt = `
    User Query: ${prompt}
    
    Metadata Context:
    ${JSON.stringify(metadata, null, 2)}
    
    Please provide response considering this metadata structure.
  `;

  return await callAI(enhancedPrompt);
}
```

### 3. **Inline Visualizations in Chat**

```typescript
// User: "Explain this flow"
async function explainFlowWithVisualization(flowPath: string) {
  const [aiExplanation, diagram] = await Promise.all([
    getAIExplanation(flowPath),
    visualizerContext.engine.visualize(flowPath),
  ]);

  showInChat({
    explanation: aiExplanation,
    diagram: diagram.html,
    interactive: true, // Allow clicking on diagram elements
  });
}
```

### 4. **Validation Suggestions with Visual Feedback**

```typescript
// AI suggests changes, visualize the impact
async function suggestWithVisualization(suggestions: Suggestion[]) {
  const currentDiagram = await visualizerContext.engine.visualize(filePath);

  // Apply suggestions virtually
  const modifiedMetadata = applyVirtualChanges(metadata, suggestions);

  // Visualize proposed changes
  const proposedDiagram = await visualizerContext.engine.visualizeFromData(modifiedMetadata);

  showComparison(currentDiagram, proposedDiagram, suggestions);
}
```

---

## API Reference

### Core Classes

#### **PluginManager**

Manages plugin lifecycle.

```typescript
class PluginManager {
  constructor(platformContext: IPlatformContext);

  // Load all plugins
  async loadPlugins(): Promise<number>;

  // Register custom plugin
  async register(plugin: IMetadataVisualizer): Promise<void>;

  // Get plugin for file
  getPluginForFile(filePath: string): IMetadataVisualizer | undefined;

  // Get all plugins
  getAllPlugins(): IMetadataVisualizer[];

  // Reload plugins
  async reloadAll(): Promise<void>;
}
```

#### **VisualizationEngine**

Main visualization engine.

```typescript
class VisualizationEngine {
  constructor(platformContext: IPlatformContext, pluginManager: PluginManager);

  // Check if file can be visualized
  canVisualize(filePath: string): boolean;

  // Visualize file
  async visualize(filePath: string, options?: VisualizationOptions): Promise<VisualizationResult>;

  // Visualize from data
  async visualizeFromData(
    data: any,
    pluginId: string,
    options?: VisualizationOptions
  ): Promise<VisualizationResult>;

  dispose(): void;
}
```

#### **VisualizationResult**

```typescript
interface VisualizationResult {
  success: boolean;
  html?: string; // HTML output
  data?: any; // Parsed metadata
  error?: string; // Error message
  pluginId?: string; // Which plugin was used
  format?: string; // Output format
}
```

---

## Advanced: Custom Plugin Provider

Provide your own plugins:

```typescript
import { IPluginProvider, IMetadataVisualizer } from 'salesforce-metadata-visualizer';
import { getAllPlugins } from 'salesforce-metadata-visualizer-plugins';

export class EinsteinPluginProvider implements IPluginProvider {
  async getPlugins(): Promise<IMetadataVisualizer[]> {
    // Get standard plugins
    const standardPlugins = getAllPlugins();

    // Add custom Einstein-specific plugins
    const customPlugins = [
      new EinsteinFlowPlugin(), // AI-enhanced flow visualization
      new EinsteinObjectPlugin(), // Object analysis with AI insights
    ];

    return [...standardPlugins, ...customPlugins];
  }

  async resolvePlugin(id: string): Promise<IMetadataVisualizer | undefined> {
    const plugins = await this.getPlugins();
    return plugins.find((p) => p.metadata.id === id);
  }
}
```

---

## Best Practices

### 1. **Lazy Initialization**

Don't initialize visualizer until needed:

```typescript
let visualizerContext: VisualizerContext | undefined;

async function getVisualizer(): Promise<VisualizerContext> {
  if (!visualizerContext) {
    visualizerContext = await initializeVisualizer(context);
  }
  return visualizerContext;
}
```

### 2. **Error Handling**

Always handle visualization errors:

```typescript
try {
  const result = await engine.visualize(filePath);
  if (!result.success) {
    showError(`Visualization failed: ${result.error}`);
  }
} catch (error) {
  logger.error('Unexpected error:', error);
}
```

### 3. **Caching**

Cache visualization results:

```typescript
const cache = new Map<string, VisualizationResult>();

async function visualizeWithCache(filePath: string) {
  const cached = cache.get(filePath);
  if (cached) {
    return cached;
  }

  const result = await engine.visualize(filePath);
  cache.set(filePath, result);
  return result;
}
```

### 4. **Dispose Resources**

Clean up when extension deactivates:

```typescript
export function deactivate() {
  visualizerContext?.engine?.dispose();
  visualizerContext = undefined;
}
```

---

## Complete Einstein GPT Integration Example

```typescript
// extension.ts
import * as vscode from 'vscode';
import { PluginManager, VisualizationEngine } from 'salesforce-metadata-visualizer';
import { VSCodePlatformContext } from './adapters/VSCodePlatformContext';

let visualizer:
  | {
      engine: VisualizationEngine;
      pluginManager: PluginManager;
    }
  | undefined;

export async function activate(context: vscode.ExtensionContext) {
  // 1. Initialize visualizer
  const platformContext = new VSCodePlatformContext({
    extensionContext: context,
    debug: false,
  });

  const pluginManager = new PluginManager(platformContext);
  const engine = new VisualizationEngine(platformContext, pluginManager);

  await pluginManager.loadPlugins();
  visualizer = { engine, pluginManager };

  // 2. Add Einstein chat command with visualization
  context.subscriptions.push(
    vscode.commands.registerCommand('einstein.chatWithDiagram', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showErrorMessage('No active editor');
        return;
      }

      // Check if file can be visualized
      if (visualizer.engine.canVisualize(editor.document.fileName)) {
        // Generate diagram
        const result = await visualizer.engine.visualize(editor.document.fileName, {
          format: 'html',
        });

        if (result.success) {
          // Show in Einstein chat with diagram
          showEinsteinChatWithDiagram({
            file: editor.document.fileName,
            diagram: result.html,
            metadata: result.data,
          });
        }
      }
    })
  );

  // 3. Add inline diagram command
  context.subscriptions.push(
    vscode.commands.registerCommand('einstein.inlineDiagram', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        return;
      }

      const result = await visualizer.engine.visualize(editor.document.fileName);
      if (result.success) {
        // Insert as Markdown in Einstein chat
        appendToChat(`\n\n## Metadata Visualization\n\n${result.html}\n\n`);
      }
    })
  );
}

export function deactivate() {
  visualizer?.engine?.dispose();
}
```

---

## Testing Your Integration

### Unit Tests

```typescript
import { describe, it, expect, beforeEach } from '@jest/globals';
import { PluginManager, VisualizationEngine } from 'salesforce-metadata-visualizer';
import { MockPlatformContext } from './mocks/MockPlatformContext';

describe('Einstein Visualizer Integration', () => {
  let platformContext: MockPlatformContext;
  let pluginManager: PluginManager;
  let engine: VisualizationEngine;

  beforeEach(async () => {
    platformContext = new MockPlatformContext();
    pluginManager = new PluginManager(platformContext);
    engine = new VisualizationEngine(platformContext, pluginManager);
    await pluginManager.loadPlugins();
  });

  it('should visualize object metadata', async () => {
    const result = await engine.visualize('Account.object-meta.xml');

    expect(result.success).toBe(true);
    expect(result.html).toContain('<svg');
    expect(result.pluginId).toBe('object-erd');
  });

  it('should handle unsupported files', async () => {
    expect(engine.canVisualize('test.txt')).toBe(false);
  });
});
```

---

## Migration Path

If you're currently using the standalone extension, migrate gradually:

### Phase 1: Dual Mode

- Keep using standalone extension via activation events
- Add framework dependency
- Test in development

### Phase 2: Hybrid

- Use framework for new features
- Keep existing integration for legacy features

### Phase 3: Full Migration

- Replace all standalone calls with framework
- Bundle plugins with your extension
- Remove standalone dependency

---

## Support & Resources

- **Framework Repository:** `salesforce-metadata-visualizer` (monorepo)
- **Plugin Repository:** `salesforce-metadata-visualizer-plugins`
- **Documentation:** See `README.md` in each package
- **Examples:** Check `packages/vscode-extension/src/` for reference implementation

---

## FAQ

**Q: Do I need to bundle plugins with my extension?**
A: Yes, add `salesforce-metadata-visualizer-plugins` as a dependency and it will bundle automatically.

**Q: Can I create custom plugins?**
A: Yes! Implement `IMetadataVisualizer` interface and register via `pluginManager.register()`.

**Q: What if I only want specific plugins?**
A: Filter in your `IPluginProvider.getPlugins()` implementation.

**Q: Does this work in web extensions?**
A: The framework is designed to be platform-agnostic. Provide web-compatible implementations of platform abstractions.

**Q: How do I customize the visualization output?**
A: Pass options to `engine.visualize()` or create custom plugins with your rendering logic.

**Q: Can multiple extensions use the framework?**
A: Yes! Each extension creates its own instance. No conflicts.

---

## Summary

The Salesforce Metadata Visualizer framework provides a clean, platform-agnostic API that any extension can use to add metadata visualization capabilities. The architecture ensures:

✅ **Zero coupling** - Framework has no VS Code dependencies
✅ **Flexible integration** - Use as much or as little as you need
✅ **Extensible** - Add custom plugins and adapters
✅ **Type-safe** - Full TypeScript support
✅ **Tested** - Comprehensive test coverage

Start with the simple integration pattern and expand as needed!
