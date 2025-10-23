# Extension-to-Extension Integration: Einstein GPT ↔ Metadata Visualizer

## Architecture Overview

Two **standalone VS Code extensions** that communicate and share UI:

```
┌─────────────────────────────────────────────────────────────┐
│  VS Code Workspace                                          │
│                                                              │
│  ┌──────────────────────────┐  ┌──────────────────────────┐│
│  │  Einstein GPT Extension  │  │  Visualizer Extension    ││
│  │  (salesforcedx-vscode-   │  │  (salesforce-metadata-   ││
│  │   einstein-gpt)          │  │   visualizer-vscode)     ││
│  │                          │  │                          ││
│  │  • Chat UI               │  │  • Preview Panels        ││
│  │  • AI Commands           │  │  • ERD/Flow Diagrams     ││
│  │  • Code Actions          │  │  • Custom Editors        ││
│  │                          │  │                          ││
│  │  [Button Click]          │  │                          ││
│  │        │                 │  │                          ││
│  │        ├─────────────────┼──┼──→ Execute Command      ││
│  │        │   vscode.       │  │     "visualizer.show"   ││
│  │        │   commands.     │  │                          ││
│  │        │   executeCommand│  │  ┌────────────────────┐ ││
│  │        │                 │  │  │  Opens Preview     │ ││
│  │        └─────────────────┼──┼─→│  Returns Result    │ ││
│  │                          │  │  └────────────────────┘ ││
│  └──────────────────────────┘  └──────────────────────────┘│
│                                                              │
│  Communication: VS Code Extension API                       │
│  - commands.executeCommand()                                │
│  - extensions.getExtension()                                │
│  - Shared webview panels                                    │
└─────────────────────────────────────────────────────────────┘
```

---

## Integration Mechanisms

### 1. Extension Detection & Activation

**Visualizer Extension** (`package.json`):

```json
{
  "name": "salesforce-metadata-visualizer-vscode",
  "extensionKind": ["workspace"],
  "activationEvents": [
    "onLanguage:xml",
    "onCommand:salesforce-metadata.showVisualizer",
    "onStartupFinished"
  ],
  "contributes": {
    "commands": [
      {
        "command": "salesforce-metadata.showVisualizer",
        "title": "Show Metadata Visualizer",
        "category": "Salesforce"
      },
      {
        "command": "salesforce-metadata.visualizeFile",
        "title": "Visualize Current File",
        "category": "Salesforce"
      },
      {
        "command": "salesforce-metadata.showObjectERD",
        "title": "Show Object ERD",
        "category": "Salesforce"
      }
    ],
    "views": {
      "salesforce-metadata": [
        {
          "id": "salesforce-metadata.preview",
          "name": "Metadata Preview",
          "when": "salesforce-metadata.hasVisualizer"
        }
      ]
    }
  }
}
```

**Einstein GPT Extension** - Detects Visualizer:

```typescript
// In Einstein GPT extension
async function checkVisualizerAvailability(): Promise<boolean> {
  const visualizerExt = vscode.extensions.getExtension(
    'salesforce.salesforce-metadata-visualizer-vscode'
  );

  if (!visualizerExt) {
    return false;
  }

  // Ensure it's activated
  if (!visualizerExt.isActive) {
    await visualizerExt.activate();
  }

  return true;
}
```

---

### 2. Command-Based Communication

Einstein GPT triggers Visualizer commands:

```typescript
// Einstein GPT: Button Click Handler
async function onVisualizeDiagramButtonClick(filePath: string) {
  const hasVisualizer = await checkVisualizerAvailability();

  if (!hasVisualizer) {
    vscode.window
      .showErrorMessage(
        'Salesforce Metadata Visualizer extension is required. Please install it.',
        'Install Extension'
      )
      .then((selection) => {
        if (selection === 'Install Extension') {
          vscode.env.openExternal(
            vscode.Uri.parse('vscode:extension/salesforce.salesforce-metadata-visualizer-vscode')
          );
        }
      });
    return;
  }

  // Execute visualizer command
  try {
    const result = await vscode.commands.executeCommand(
      'salesforce-metadata.visualizeFile',
      filePath,
      {
        source: 'einstein-gpt',
        returnResult: true,
      }
    );

    // Result is returned from Visualizer extension
    if (result) {
      handleVisualizationResult(result);
    }
  } catch (error) {
    console.error('Failed to execute visualizer command:', error);
  }
}
```

**Visualizer Extension** - Command Handler:

```typescript
// Visualizer extension
context.subscriptions.push(
  vscode.commands.registerCommand(
    'salesforce-metadata.visualizeFile',
    async (filePath: string, options?: VisualizationCommandOptions) => {
      // Track who called this
      const source = options?.source || 'direct';

      // Generate visualization
      const result = await engine.visualize(filePath);

      // Show in panel
      await showInVisualizerPanel(result);

      // If caller wants result back
      if (options?.returnResult) {
        return {
          success: result.success,
          html: result.html,
          data: result.data,
          panelId: currentPanelId,
        };
      }
    }
  )
);
```

---

### 3. Shared Commands (Einstein GPT Buttons)

Add Einstein-specific commands that Visualizer responds to:

**Visualizer** `package.json`:

```json
{
  "contributes": {
    "commands": [
      {
        "command": "salesforce-metadata.showInEinsteinContext",
        "title": "Show Diagram in Einstein Context",
        "category": "Salesforce"
      },
      {
        "command": "salesforce-metadata.explainWithDiagram",
        "title": "Explain with Diagram (Einstein)",
        "category": "Salesforce"
      }
    ]
  }
}
```

**Einstein GPT** - Add Buttons:

```typescript
// In Einstein chat webview
<button onclick="vscode.postMessage({
  command: 'visualizeDiagram',
  filePath: '${filePath}'
})">
  📊 Show Diagram
</button>

<button onclick="vscode.postMessage({
  command: 'explainWithDiagram',
  filePath: '${filePath}'
})">
  🤖 Explain with AI + Diagram
</button>
```

**Einstein GPT** - Message Handler:

```typescript
// Einstein webview message handler
webviewView.webview.onDidReceiveMessage(async (message) => {
  switch (message.command) {
    case 'visualizeDiagram':
      await vscode.commands.executeCommand(
        'salesforce-metadata.showInEinsteinContext',
        message.filePath,
        {
          embedInEinstein: true,
          showInPanel: true,
        }
      );
      break;

    case 'explainWithDiagram':
      // First get diagram
      const diagram = await vscode.commands.executeCommand(
        'salesforce-metadata.visualizeFile',
        message.filePath,
        { returnResult: true }
      );

      // Then get AI explanation with diagram context
      const explanation = await getAIExplanation(message.filePath, diagram.html);

      // Show both in Einstein chat
      appendToEinsteinChat({
        explanation,
        diagram: diagram.html,
      });
      break;
  }
});
```

---

### 4. Webview Panel Sharing

Show Visualizer panels when Einstein is active:

**Visualizer Extension** - Context-Aware Panels:

```typescript
// Visualizer: Check if Einstein is active
function isEinsteinActive(): boolean {
  const einsteinExt = vscode.extensions.getExtension('salesforce.salesforcedx-vscode-einstein-gpt');
  return einsteinExt?.isActive ?? false;
}

// Auto-show visualizer panel when Einstein is active
vscode.extensions.onDidChange(() => {
  if (isEinsteinActive()) {
    // Make visualizer panels visible
    vscode.commands.executeCommand('setContext', 'salesforce-metadata.einsteinIntegration', true);
  }
});
```

**Visualizer** `package.json`:

```json
{
  "contributes": {
    "views": {
      "salesforce-metadata": [
        {
          "id": "salesforce-metadata.preview",
          "name": "Metadata Preview",
          "when": "salesforce-metadata.hasVisualizer"
        },
        {
          "id": "salesforce-metadata.einsteinPanel",
          "name": "Einstein: Diagrams",
          "when": "salesforce-metadata.einsteinIntegration"
        }
      ]
    }
  }
}
```

---

### 5. Extension API Export (Optional)

Visualizer can export a programmatic API:

**Visualizer Extension** - Export API:

```typescript
// In Visualizer extension.ts
export interface VisualizerExtensionAPI {
  visualize(filePath: string, options?: any): Promise<VisualizationResult>;
  canVisualize(filePath: string): boolean;
  getPlugins(): PluginInfo[];
  onVisualizationComplete: vscode.Event<VisualizationResult>;
}

export function activate(context: vscode.ExtensionContext): VisualizerExtensionAPI {
  // ... normal activation ...

  // Export API for other extensions
  return {
    visualize: async (filePath, options) => {
      return await engine.visualize(filePath, options);
    },
    canVisualize: (filePath) => {
      return engine.canVisualize(filePath);
    },
    getPlugins: () => {
      return pluginManager.getAllPlugins().map((p) => ({
        id: p.metadata.id,
        name: p.metadata.name,
        version: p.metadata.version,
      }));
    },
    onVisualizationComplete: visualizationCompleteEmitter.event,
  };
}
```

**Einstein GPT** - Use API:

```typescript
// In Einstein extension
const visualizerExt = vscode.extensions.getExtension<VisualizerExtensionAPI>(
  'salesforce.salesforce-metadata-visualizer-vscode'
);

if (visualizerExt) {
  const api = await visualizerExt.activate();

  // Direct API calls
  const result = await api.visualize('Account.object-meta.xml');

  // Listen for events
  api.onVisualizationComplete((result) => {
    console.log('Visualization completed:', result);
  });

  // Check capabilities
  if (api.canVisualize(currentFile)) {
    showVisualizeDiagramButton();
  }
}
```

---

## Implementation Plan

### Phase 1: Basic Command Integration (Week 1)

**Visualizer Extension:**

1. Add public commands in `package.json`
2. Implement command handlers that return results
3. Add context keys for Einstein detection

**Einstein Extension:**

1. Detect Visualizer extension
2. Add "Show Diagram" button in chat
3. Execute Visualizer commands on button click

### Phase 2: Webview Panel Integration (Week 2)

**Visualizer Extension:**

1. Add Einstein-specific view container
2. Show panels when Einstein is active
3. Context-aware panel visibility

**Einstein Extension:**

1. Embed visualizer panels in Einstein UI
2. Handle panel lifecycle
3. Coordinate panel states

### Phase 3: API Export (Week 3)

**Visualizer Extension:**

1. Export typed API from `activate()`
2. Add event emitters
3. Document API usage

**Einstein Extension:**

1. Import Visualizer API
2. Use direct API calls for better control
3. Subscribe to visualization events

---

## Code Examples

### Einstein GPT: Add Visualizer Button

```typescript
// src/chat/EinsteinChatProvider.ts
import * as vscode from 'vscode';

export class EinsteinChatProvider {
  // Check if visualizer is available
  private async hasVisualizer(): Promise<boolean> {
    const ext = vscode.extensions.getExtension('salesforce.salesforce-metadata-visualizer-vscode');
    return ext !== undefined && ext.isActive;
  }

  // Generate chat HTML with visualizer button
  private async getChatHTML(filePath: string): Promise<string> {
    const hasViz = await this.hasVisualizer();

    return `
      <div class="chat-message">
        <p>I can help you with this file.</p>
        
        ${
          hasViz
            ? `
          <button 
            class="visualize-button"
            onclick="visualizeFile('${filePath}')">
            📊 Show Diagram
          </button>
        `
            : `
          <button 
            class="install-visualizer"
            onclick="installVisualizer()">
            📊 Install Metadata Visualizer
          </button>
        `
        }
      </div>

      <script>
        const vscode = acquireVsCodeApi();

        function visualizeFile(filePath) {
          vscode.postMessage({
            type: 'visualize',
            filePath: filePath
          });
        }

        function installVisualizer() {
          vscode.postMessage({
            type: 'installExtension',
            extensionId: 'salesforce.salesforce-metadata-visualizer-vscode'
          });
        }
      </script>
    `;
  }

  // Handle messages from webview
  private handleWebviewMessage(message: any) {
    switch (message.type) {
      case 'visualize':
        this.triggerVisualization(message.filePath);
        break;

      case 'installExtension':
        vscode.commands.executeCommand(
          'workbench.extensions.installExtension',
          message.extensionId
        );
        break;
    }
  }

  // Trigger visualizer
  private async triggerVisualization(filePath: string) {
    try {
      await vscode.commands.executeCommand('salesforce-metadata.visualizeFile', filePath, {
        source: 'einstein-chat',
        focus: true,
      });
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to visualize: ${error}`);
    }
  }
}
```

### Visualizer: Detect Einstein & Show Panels

```typescript
// packages/vscode-extension/src/extension.ts
import * as vscode from 'vscode';

export async function activate(context: vscode.ExtensionContext) {
  // ... existing activation ...

  // Detect Einstein GPT extension
  const einsteinExt = vscode.extensions.getExtension('salesforce.salesforcedx-vscode-einstein-gpt');

  if (einsteinExt) {
    // Einstein is installed
    await vscode.commands.executeCommand(
      'setContext',
      'salesforce-metadata.einsteinInstalled',
      true
    );

    // Listen for Einstein activation
    if (!einsteinExt.isActive) {
      vscode.extensions.onDidChange(() => {
        if (einsteinExt.isActive) {
          onEinsteinActivated();
        }
      });
    } else {
      onEinsteinActivated();
    }
  }

  // Register Einstein-specific commands
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'salesforce-metadata.showInEinsteinContext',
      async (filePath: string, options?: any) => {
        const result = await engine.visualize(filePath);

        // Show in visualizer panel
        await showInVisualizerPanel(result);

        // If Einstein wants to embed it
        if (options?.embedInEinstein) {
          // Return result for Einstein to display
          return result;
        }
      }
    )
  );
}

function onEinsteinActivated() {
  console.log('✅ Einstein GPT detected - enabling integrations');

  // Show Einstein-specific panels
  vscode.commands.executeCommand('setContext', 'salesforce-metadata.einsteinIntegration', true);

  // Add Einstein-specific features
  registerEinsteinIntegrationFeatures();
}
```

### Visualizer: Update package.json

```json
{
  "name": "salesforce-metadata-visualizer-vscode",
  "contributes": {
    "commands": [
      {
        "command": "salesforce-metadata.visualizeFile",
        "title": "Visualize Current File",
        "category": "Salesforce Metadata"
      },
      {
        "command": "salesforce-metadata.showInEinsteinContext",
        "title": "Show Diagram (Einstein)",
        "category": "Salesforce Metadata"
      }
    ],
    "views": {
      "salesforce-metadata": [
        {
          "id": "salesforce-metadata.preview",
          "name": "Metadata Preview",
          "when": "salesforce-metadata.hasVisualizer"
        }
      ],
      "salesforce-einstein": [
        {
          "id": "salesforce-metadata.einsteinDiagrams",
          "name": "Diagrams",
          "when": "salesforce-metadata.einsteinIntegration"
        }
      ]
    }
  },
  "extensionDependencies": [],
  "extensionPack": []
}
```

---

## Activation Flow

```
┌─────────────────────────────────────────────────┐
│ User Opens VS Code                              │
└────────────┬────────────────────────────────────┘
             │
┌────────────▼────────────────────────────────────┐
│ Einstein GPT Extension Activates                │
│ - Chat UI loads                                 │
│ - Check for Visualizer extension                │
└────────────┬────────────────────────────────────┘
             │
             ├─── Visualizer NOT Found ───┐
             │                             │
             │                   ┌─────────▼─────────┐
             │                   │ Hide diagram      │
             │                   │ buttons           │
             │                   │ Show "Install"    │
             │                   └───────────────────┘
             │
             └─── Visualizer Found ───┐
                                      │
                           ┌──────────▼───────────┐
                           │ Activate Visualizer  │
                           │ Extension            │
                           └──────────┬───────────┘
                                      │
                           ┌──────────▼───────────┐
                           │ Set context flags    │
                           │ Show diagram buttons │
                           │ Show panels          │
                           └──────────────────────┘
```

---

## Benefits of This Approach

✅ **Loose Coupling** - Extensions remain independent
✅ **No Code Duplication** - Visualizer does all visualization
✅ **Graceful Degradation** - Einstein works without Visualizer
✅ **User Choice** - Users can install extensions separately
✅ **Clear Responsibilities** - Each extension has its domain
✅ **Standard VS Code Pattern** - Uses built-in extension API

---

## Summary

This design allows:

1. **Einstein GPT** to trigger Visualizer features via commands
2. **Visualizer panels** to appear when Einstein is active
3. **Buttons in Einstein chat** that open diagrams
4. **Both extensions** to work independently
5. **Optional tight integration** via exported API

No need to bundle the framework - clean extension-to-extension communication! 🎉
