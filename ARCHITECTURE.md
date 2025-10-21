# Salesforce Metadata Visualizer - Architecture & Code Execution

## Table of Contents

1. [Overview](#overview)
2. [Repository Structure](#repository-structure)
3. [Architecture Layers](#architecture-layers)
4. [Module Responsibilities](#module-responsibilities)
5. [Code Execution Flow](#code-execution-flow)
6. [Plugin System](#plugin-system)
7. [Platform Abstraction](#platform-abstraction)
8. [Key Design Patterns](#key-design-patterns)
9. [Testing Strategy](#testing-strategy)
10. [Build & Deployment](#build--deployment)

---

## Overview

The Salesforce Metadata Visualizer is a **platform-agnostic** framework for visualizing Salesforce metadata (Objects, Flows, Permission Sets, Flexi Pages) with interactive diagrams. It follows a **2-repository monorepo architecture** with complete separation between:

- **Platform-agnostic core framework** (100% platform-independent)
- **Platform adapters** (VS Code, future: CLI, Web)
- **Plugin implementations** (metadata parsers and renderers)

### Key Architectural Goals

- ✅ **Platform Independence**: Core framework has ZERO VS Code dependencies
- ✅ **Extensibility**: Plugin-based architecture for new metadata types
- ✅ **Maintainability**: Clear separation of concerns
- ✅ **Testability**: Unit tests (Jest) + Integration tests (Mocha)
- ✅ **Type Safety**: Full TypeScript with strict mode

---

## Repository Structure

### Repository 1: `salesforce-metadata-visualizer` (Monorepo)

```
salesforce-metadata-visualizer/
├── packages/
│   ├── framework/                    # Platform-agnostic core
│   │   ├── src/
│   │   │   ├── abstractions/         # Platform interfaces
│   │   │   │   ├── IFileSystem.ts
│   │   │   │   ├── ILogger.ts
│   │   │   │   ├── IConfigStore.ts
│   │   │   │   ├── IUIRenderer.ts
│   │   │   │   └── IPlatformContext.ts
│   │   │   ├── core/                 # Core engine
│   │   │   │   ├── PluginManager.ts
│   │   │   │   ├── VisualizationEngine.ts
│   │   │   │   └── __tests__/
│   │   │   ├── sdk/                  # Plugin SDK
│   │   │   │   ├── base/
│   │   │   │   │   ├── BaseVisualizer.ts
│   │   │   │   │   ├── BaseParser.ts
│   │   │   │   │   └── BaseRenderer.ts
│   │   │   │   ├── contracts/
│   │   │   │   │   ├── IMetadataVisualizer.ts
│   │   │   │   │   ├── IMetadataParser.ts
│   │   │   │   │   └── IMetadataRenderer.ts
│   │   │   │   └── types/
│   │   │   └── index.ts
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── jest.config.js
│   │
│   └── vscode-extension/             # VS Code Platform Adapter
│       ├── src/
│       │   ├── adapters/             # Platform implementations
│       │   │   └── vscode/
│       │   │       ├── VSCodeFileSystem.ts
│       │   │       ├── VSCodeLogger.ts
│       │   │       ├── VSCodeConfigStore.ts
│       │   │       ├── VSCodeUIRenderer.ts
│       │   │       └── createVSCodeContext.ts
│       │   ├── activation/           # Extension lifecycle
│       │   │   ├── initializeFramework.ts
│       │   │   ├── registerCommands.ts
│       │   │   └── registerListeners.ts
│       │   ├── core/                 # VS Code-specific UI
│       │   │   ├── PreviewManager.ts
│       │   │   ├── WebviewHost.ts
│       │   │   ├── GenericEditorProvider.ts
│       │   │   └── modes/
│       │   ├── test/                 # Integration tests (Mocha)
│       │   │   ├── runTest.ts
│       │   │   └── suite/
│       │   └── extension.ts          # Entry point
│       ├── package.json
│       ├── webpack.config.js
│       └── tsconfig.json
│
├── .vscode/
│   ├── launch.json                   # Debug configuration
│   └── tasks.json                    # Build tasks
└── package.json                      # Root workspace config
```

### Repository 2: `salesforce-metadata-visualizer-plugins`

```
salesforce-metadata-visualizer-plugins/
├── src/
│   ├── visualizers/
│   │   ├── object/                   # Salesforce Object visualizer
│   │   │   ├── ObjectVisualizer.ts
│   │   │   ├── ObjectParser.ts
│   │   │   └── ObjectRenderer.ts
│   │   ├── flow/                     # Flow visualizer
│   │   │   ├── FlowVisualizer.ts
│   │   │   ├── FlowParser.ts
│   │   │   └── FlowRenderer.ts
│   │   ├── permissionset/            # Permission Set visualizer
│   │   │   ├── PermissionSetVisualizer.ts
│   │   │   ├── PermissionSetParser.ts
│   │   │   └── PermissionSetRenderer.ts
│   │   └── flexipage/                # Flexi Page visualizer
│   │       ├── FlexiPageVisualizer.ts
│   │       ├── FlexiPageParser.ts
│   │       └── FlexiPageRenderer.ts
│   └── index.ts
├── package.json
└── tsconfig.json
```

---

## Architecture Layers

### Layer 1: Platform Abstractions (Framework)

**Location**: `packages/framework/src/abstractions/`

Defines platform-independent interfaces that any platform must implement:

```typescript
// Core platform context that holds all platform implementations
export interface IPlatformContext {
  platformType: PlatformType; // 'vscode' | 'node' | 'browser'
  fileSystem: IFileSystem; // File operations
  logger: ILogger; // Logging
  config: IConfigStore; // Configuration
  ui: IUIRenderer; // UI rendering
  storagePath: string; // Storage directory
  globalStoragePath: string; // Global storage
  version: string; // Platform version
  platformData?: Record<string, any>; // Platform-specific data
  dispose(): void; // Cleanup
}

// File system operations
export interface IFileSystem {
  readFile(path: string): Promise<Result<string>>;
  writeFile(path: string, content: string): Promise<Result<void>>;
  exists(path: string): Promise<Result<boolean>>;
  getMetadata(path: string): Promise<Result<FileMetadata>>;
  listFiles(directory: string, pattern?: string): Promise<Result<string[]>>;
  getWorkspaceRoot(): Promise<Result<string>>;
  normalizePath(path: string): string;
}

// Logging operations
export interface ILogger {
  debug(message: string, ...args: any[]): void;
  info(message: string, ...args: any[]): void;
  warn(message: string, ...args: any[]): void;
  error(message: string, error?: Error): void;
  success(message: string, ...args: any[]): void;
  log(message: string, ...args: any[]): void;
  setLevel(level: LogLevel): void;
  getLevel(): LogLevel;
  createChild(prefix: string): ILogger;
}

// Configuration storage
export interface IConfigStore {
  get<T = ConfigValue>(key: string, defaultValue?: T): Promise<Result<T>>;
  set(key: string, value: ConfigValue, scope?: ConfigScope): Promise<Result<void>>;
  has(key: string): Promise<Result<boolean>>;
  getSection(section: string): Promise<Result<Record<string, ConfigValue>>>;
  onDidChange(callback: (e: ConfigChangeEvent) => void): Disposable;
}

// UI rendering operations
export interface IUIRenderer {
  createPanel(options: PanelOptions): Result<IPanel>;
  showNotification(message: string, severity: NotificationSeverity): void;
  showProgress(task: ProgressTask): Promise<Result<void>>;
  showQuickPick(items: string[], options?: QuickPickOptions): Promise<Result<string | undefined>>;
  showInputBox(options?: InputBoxOptions): Promise<Result<string | undefined>>;
  getTheme(): Theme;
  onDidChangeTheme(callback: (theme: Theme) => void): Disposable;
}
```

**Responsibility**: Define the contract that ANY platform must fulfill to run the framework.

---

### Layer 2: Core Framework (Framework)

**Location**: `packages/framework/src/core/`

Platform-agnostic orchestration logic.

#### PluginManager

```typescript
export class PluginManager {
  private plugins: Map<string, IMetadataVisualizer<any>> = new Map();

  // Register a plugin
  registerPlugin(plugin: IMetadataVisualizer<any>): void;

  // Unregister a plugin
  unregisterPlugin(pluginId: string): void;

  // Find the right plugin for a file
  findPluginForFile(filePath: string): IMetadataVisualizer<any> | null;

  // Get plugin by ID
  getPluginById(pluginId: string): IMetadataVisualizer<any> | undefined;

  // Get all plugins
  getAllPlugins(): IMetadataVisualizer<any>[];

  // Cleanup
  dispose(): void;
}
```

**Responsibility**: Manage plugin lifecycle, registration, and discovery.

#### VisualizationEngine

```typescript
export class VisualizationEngine {
  constructor(
    private pluginManager: PluginManager,
    private context: IPlatformContext
  ) {}

  // Initialize all plugins with platform context
  async initialize(): Promise<void>;

  // Visualize a file
  async visualize(filePath: string): Promise<Result<VisualizationResult>>;

  // Get available visualizations for a file
  getAvailableVisualizations(filePath: string): VisualizerMetadata[];

  // Cleanup
  dispose(): void;
}
```

**Responsibility**: Orchestrate the visualization process, coordinate plugins and platform.

---

### Layer 3: Plugin SDK (Framework)

**Location**: `packages/framework/src/sdk/`

Provides base classes and interfaces for plugin developers.

#### Base Classes

**BaseVisualizer**

```typescript
export abstract class BaseVisualizer<TData> implements IMetadataVisualizer<TData> {
  protected context: IPlatformContext;
  protected logger: ILogger;

  abstract metadata: PluginMetadata;
  abstract parser: IMetadataParser<TData>;
  abstract renderer: IMetadataRenderer<TData>;

  // Initialize with platform context
  async initialize(context: IPlatformContext): Promise<void>;

  // Check if can handle file
  canHandle(filePath: string): boolean;

  // Visualize
  async visualize(filePath: string): Promise<VisualizationResult>;

  // Handle webview messages
  async handleMessage(message: WebviewMessage): Promise<any>;

  // Get available actions
  getActions(): VisualizerAction[];

  // Dispose
  dispose(): void;
}
```

**BaseParser**

```typescript
export abstract class BaseParser<TData> implements IMetadataParser<TData> {
  // Parse file to structured data
  abstract parse(filePath: string): Promise<Result<TData>>;

  // Validate parsed data
  validate(data: TData): ValidationResult;

  // Parse multiple files in batch
  async parseBatch(filePaths: string[]): Promise<Array<Result<TData>>>;
}
```

**BaseRenderer**

```typescript
export abstract class BaseRenderer<TData> implements IMetadataRenderer<TData> {
  // Render data to HTML
  abstract render(data: TData, options?: RenderOptions): Promise<Result<string>>;

  // Get required assets (CSS, JS)
  getAssets(): RendererAssets;

  // Handle interactive actions
  async handleAction(action: string, data: any): Promise<Result<any>>;
}
```

**Responsibility**: Provide reusable functionality for plugin developers.

---

### Layer 4: Platform Adapters (Extension)

**Location**: `packages/vscode-extension/src/adapters/vscode/`

VS Code-specific implementations of platform abstractions.

#### VSCodeFileSystem

```typescript
export class VSCodeFileSystem implements IFileSystem {
  async readFile(path: string): Promise<Result<string>> {
    const uri = vscode.Uri.file(path);
    const content = await vscode.workspace.fs.readFile(uri);
    return { success: true, data: Buffer.from(content).toString('utf8') };
  }

  async writeFile(path: string, content: string): Promise<Result<void>> {
    const uri = vscode.Uri.file(path);
    await vscode.workspace.fs.writeFile(uri, Buffer.from(content, 'utf8'));
    return { success: true, data: undefined };
  }

  // ... other IFileSystem methods using vscode.workspace.fs
}
```

#### VSCodeLogger

```typescript
export class VSCodeLogger implements ILogger {
  private outputChannel: vscode.OutputChannel;

  constructor(private debugMode: boolean = false) {
    this.outputChannel = vscode.window.createOutputChannel('Metadata Visualizer');
  }

  info(message: string, ...args: any[]): void {
    this.outputChannel.appendLine(`[INFO] ${message}`);
    if (this.debugMode) console.log(message, ...args);
  }

  // ... other ILogger methods
}
```

#### VSCodeUIRenderer

```typescript
export class VSCodeUIRenderer implements IUIRenderer {
  createPanel(options: PanelOptions): Result<IPanel> {
    const panel = vscode.window.createWebviewPanel(
      options.viewType,
      options.title,
      vscode.ViewColumn.Beside,
      { enableScripts: true, retainContextWhenHidden: true }
    );

    return {
      success: true,
      data: new VSCodePanel(panel),
    };
  }

  showNotification(message: string, severity: NotificationSeverity): void {
    switch (severity) {
      case 'info':
        vscode.window.showInformationMessage(message);
        break;
      case 'warning':
        vscode.window.showWarningMessage(message);
        break;
      case 'error':
        vscode.window.showErrorMessage(message);
        break;
    }
  }

  // ... other IUIRenderer methods
}
```

#### createVSCodeContext

```typescript
export function createVSCodeContext(options: {
  extensionContext: vscode.ExtensionContext;
  debug?: boolean;
}): IPlatformContext {
  const { extensionContext, debug = false } = options;

  return {
    platformType: 'vscode' as PlatformType,
    fileSystem: new VSCodeFileSystem(),
    logger: new VSCodeLogger(debug),
    config: new VSCodeConfigStore(),
    ui: new VSCodeUIRenderer(),
    storagePath: extensionContext.storageUri?.fsPath || '',
    globalStoragePath: extensionContext.globalStorageUri.fsPath,
    version: extensionContext.extension?.packageJSON?.version || '0.0.0',
    platformData: { vscode: { extensionContext } },
    dispose: () => {
      /* cleanup */
    },
  };
}
```

**Responsibility**: Bridge the framework's platform abstractions to VS Code's API.

---

### Layer 5: VS Code Extension UI (Extension)

**Location**: `packages/vscode-extension/src/core/`

VS Code-specific UI components.

#### PreviewManager

```typescript
export class PreviewManager {
  constructor(
    private context: vscode.ExtensionContext,
    private pluginManager: PluginManager
  ) {}

  // Show preview for a file
  async showPreview(
    documentUri: vscode.Uri,
    extensionUri: vscode.Uri,
    mode: VisualizationMode = VisualizationMode.PRO_CODE
  ): Promise<void> {
    // 1. Find appropriate plugin
    const plugin = this.pluginManager.findPluginForFile(filePath);

    // 2. Parse metadata
    const parseResult = await plugin.parser.parse(filePath);

    // 3. Render HTML
    const renderResult = await plugin.renderer.render(parseResult.data);

    // 4. Show in webview
    await this.showInWebview(renderResult.data, mode);
  }

  // Check if file is supported
  isSupportedFile(filePath: string): boolean;

  // Refresh current preview
  async refreshPreview(): Promise<void>;

  // Close preview
  closePreview(): void;
}
```

#### WebviewHost

```typescript
export class WebviewHost {
  private webviewPanel: vscode.WebviewPanel;

  // Create webview
  create(options: WebviewOptions): void;

  // Update HTML content
  updateContent(html: string): void;

  // Send message to webview
  postMessage(message: any): void;

  // Handle messages from webview
  onDidReceiveMessage(handler: (message: any) => void): void;

  // Show/hide
  reveal(): void;
  dispose(): void;
}
```

#### VisualizerModeFactory

```typescript
export class VisualizerModeFactory {
  // Create mode implementation
  static createMode(mode: VisualizationMode): IVisualizerMode {
    switch (mode) {
      case VisualizationMode.EASY:
        return new EasyVisualizerMode(); // Full-screen
      case VisualizationMode.PRO_CODE:
        return new ProCodeVisualizerMode(); // Side-by-side
      default:
        return new ProCodeVisualizerMode();
    }
  }
}
```

**Responsibility**: Manage VS Code-specific UI interactions and webview hosting.

---

### Layer 6: Plugin Implementations (Plugins Repo)

**Location**: `salesforce-metadata-visualizer-plugins/src/visualizers/`

Concrete implementations for each metadata type.

#### ObjectVisualizer (Example)

```typescript
export class ObjectVisualizer extends BaseVisualizer<SalesforceObject> {
  metadata: PluginMetadata = {
    id: 'salesforce-object',
    name: 'Salesforce Object Visualizer',
    version: '1.0.0',
    description: 'Visualize Salesforce Object metadata as ERD diagrams',
    filePatterns: ['.object-meta.xml'],
    icon: 'database',
    priority: 100,
  };

  parser = new ObjectParser();
  renderer = new ObjectRenderer();

  async initialize(context: IPlatformContext): Promise<void> {
    await super.initialize(context);
    this.logger.info('Object visualizer initialized');
  }

  canHandle(filePath: string): boolean {
    return filePath.endsWith('.object-meta.xml');
  }

  async handleMessage(message: WebviewMessage): Promise<any> {
    switch (message.command) {
      case 'showFieldDetails':
        return this.showFieldDetails(message.payload);
      case 'exportDiagram':
        return this.exportDiagram(message.payload);
      default:
        return null;
    }
  }

  getActions(): VisualizerAction[] {
    return [
      { id: 'export-svg', label: 'Export as SVG', icon: 'save' },
      { id: 'export-png', label: 'Export as PNG', icon: 'save' },
    ];
  }
}
```

**Responsibility**: Implement parsing, rendering, and interaction for specific metadata types.

---

## Code Execution Flow

### 1. Extension Activation

```
User opens VS Code with .object-meta.xml file
    ↓
VSCode calls activate() in extension.ts
    ↓
extension.ts → activation/index.ts → initializeFramework()
    ↓
Create IPlatformContext using createVSCodeContext()
    ↓
Initialize PluginManager
    ↓
Load all plugins from salesforce-metadata-visualizer-plugins
    ↓
Initialize VisualizationEngine with PluginManager + IPlatformContext
    ↓
Register VS Code commands (registerCommands)
    ↓
Register VS Code listeners (registerListeners)
    ↓
Extension ready ✓
```

**Code Path**:

```typescript
// packages/vscode-extension/src/extension.ts
export async function activate(context: vscode.ExtensionContext) {
  console.log('Activating Salesforce Metadata Visualizer...');

  // Initialize framework
  const { engine, pluginManager, platformContext } = await initializeFramework(context);

  // Register commands
  registerCommands(context, engine, pluginManager);

  // Register listeners
  registerListeners(context, engine, pluginManager, previewManager);

  console.log('Extension activated successfully');
}

// packages/vscode-extension/src/activation/initializeFramework.ts
export async function initializeFramework(context: vscode.ExtensionContext) {
  // 1. Create platform context
  const platformContext = createVSCodeContext({
    extensionContext: context,
    debug: true,
  });

  // 2. Initialize plugin manager
  const pluginManager = new PluginManager();

  // 3. Load plugins
  const plugins = getAllPlugins(); // From plugins package
  plugins.forEach((plugin) => {
    pluginManager.registerPlugin(plugin);
    plugin.initialize(platformContext);
  });

  // 4. Initialize visualization engine
  const engine = new VisualizationEngine(pluginManager, platformContext);
  await engine.initialize();

  return { engine, pluginManager, platformContext };
}
```

---

### 2. File Visualization Flow

```
User opens Account.object-meta.xml
    ↓
VS Code onDidChangeActiveTextEditor event fires
    ↓
registerListeners.ts detects metadata file (150ms debounce)
    ↓
PreviewManager.showPreview(documentUri, mode)
    ↓
PreviewManager asks PluginManager: findPluginForFile()
    ↓
PluginManager iterates plugins, finds ObjectVisualizer (canHandle = true)
    ↓
PreviewManager calls ObjectVisualizer.visualize(filePath)
    ↓
ObjectVisualizer.visualize() sequence:
  1. ObjectParser.parse() → reads XML via IFileSystem
  2. Validates and transforms to SalesforceObject model
  3. ObjectRenderer.render() → generates HTML with diagram
  4. Returns VisualizationResult { html, title, actions }
    ↓
PreviewManager creates WebviewHost
    ↓
WebviewHost.updateContent(html) → shows in VS Code webview panel
    ↓
User sees interactive ERD diagram ✓
```

**Code Path**:

```typescript
// packages/vscode-extension/src/activation/registerListeners.ts
export function registerListeners(...) {
  let debounceTimer: NodeJS.Timeout | undefined;
  let lastProcessedFile: string | undefined;

  const onDidChangeActiveTextEditor = vscode.window.onDidChangeActiveTextEditor(
    async (editor) => {
      if (debounceTimer) clearTimeout(debounceTimer);
      if (!editor) return;

      const filePath = editor.document.fileName;
      if (filePath === lastProcessedFile) return; // Prevent duplicates

      if (previewManager.isSupportedFile(filePath)) {
        debounceTimer = setTimeout(async () => {
          lastProcessedFile = filePath;
          await previewManager.showPreview(
            editor.document.uri,
            context.extensionUri
          );
        }, 150);
      }
    }
  );
}

// packages/vscode-extension/src/core/PreviewManager.ts
async showPreview(documentUri: vscode.Uri, mode: VisualizationMode) {
  const filePath = documentUri.fsPath;

  // Find plugin
  const plugin = this.pluginManager.findPluginForFile(filePath);
  if (!plugin) {
    this.logger.warn(`No plugin found for: ${filePath}`);
    return;
  }

  // Visualize
  const result = await plugin.visualize(filePath);
  if (!result.success) {
    this.showError(result.error);
    return;
  }

  // Show in webview
  await this.webviewHost.updateContent(result.data.html);
  this.logger.info(`Visualization complete: ${plugin.metadata.name}`);
}

// packages/framework/src/core/PluginManager.ts
findPluginForFile(filePath: string): IMetadataVisualizer<any> | null {
  for (const plugin of this.plugins.values()) {
    if (plugin.canHandle(filePath)) {
      return plugin;
    }
  }
  return null;
}

// salesforce-metadata-visualizer-plugins/src/visualizers/object/ObjectVisualizer.ts
async visualize(filePath: string): Promise<VisualizationResult> {
  // Parse
  const parseResult = await this.parser.parse(filePath);
  if (!parseResult.success) {
    throw new Error(`Parse failed: ${parseResult.error}`);
  }

  // Render
  const renderResult = await this.renderer.render(parseResult.data);
  if (!renderResult.success) {
    throw new Error(`Render failed: ${renderResult.error}`);
  }

  return {
    html: renderResult.data,
    title: parseResult.data.label,
    actions: this.getActions()
  };
}
```

---

### 3. User Interaction Flow

```
User clicks "Export as SVG" button in webview
    ↓
Webview sends message via postMessage({ command: 'exportSvg' })
    ↓
WebviewHost.onDidReceiveMessage() catches message
    ↓
Routes to ObjectVisualizer.handleMessage(message)
    ↓
ObjectVisualizer processes command:
  1. Generates SVG content
  2. Uses IPlatformContext.fileSystem.writeFile()
  3. Uses IPlatformContext.ui.showNotification("Exported!")
    ↓
User sees success notification + file saved ✓
```

**Code Path**:

```typescript
// Webview JavaScript
document.getElementById('export-svg-btn').addEventListener('click', () => {
  vscode.postMessage({ command: 'exportSvg', payload: { format: 'svg' } });
});

// packages/vscode-extension/src/core/WebviewHost.ts
this.webviewPanel.webview.onDidReceiveMessage(async (message) => {
  const result = await this.messageHandler(message);
  if (result) {
    this.webviewPanel.webview.postMessage({
      id: message.id,
      result
    });
  }
});

// salesforce-metadata-visualizer-plugins/src/visualizers/object/ObjectVisualizer.ts
async handleMessage(message: WebviewMessage): Promise<any> {
  switch (message.command) {
    case 'exportSvg':
      return await this.exportAsSvg(message.payload);
    default:
      return null;
  }
}

private async exportAsSvg(payload: any): Promise<any> {
  // Generate SVG
  const svg = this.generateSvgContent();

  // Save using platform abstraction
  const savePath = `${this.context.storagePath}/export.svg`;
  const saveResult = await this.context.fileSystem.writeFile(savePath, svg);

  if (saveResult.success) {
    this.context.ui.showNotification('SVG exported successfully!', 'info');
  }

  return { success: saveResult.success };
}
```

---

## Module Responsibilities

### Framework Modules

| Module                     | Responsibility                         | Platform Dependent? |
| -------------------------- | -------------------------------------- | ------------------- |
| `abstractions/`            | Define platform contracts (interfaces) | ❌ No               |
| `core/PluginManager`       | Plugin lifecycle management            | ❌ No               |
| `core/VisualizationEngine` | Orchestrate visualization              | ❌ No               |
| `sdk/base/BaseVisualizer`  | Base class for plugins                 | ❌ No               |
| `sdk/base/BaseParser`      | Base class for parsers                 | ❌ No               |
| `sdk/base/BaseRenderer`    | Base class for renderers               | ❌ No               |
| `sdk/contracts/`           | Plugin interfaces                      | ❌ No               |
| `sdk/types/`               | Shared types                           | ❌ No               |
| `sdk/utils/`               | Utility functions                      | ❌ No               |

### Extension Modules

| Module                           | Responsibility                     | Platform Dependent? |
| -------------------------------- | ---------------------------------- | ------------------- |
| `adapters/vscode/`               | VS Code platform implementations   | ✅ Yes              |
| `activation/initializeFramework` | Bootstrap framework with platform  | ✅ Yes              |
| `activation/registerCommands`    | Register VS Code commands          | ✅ Yes              |
| `activation/registerListeners`   | Register VS Code event listeners   | ✅ Yes              |
| `core/PreviewManager`            | Manage visualization previews      | ✅ Yes              |
| `core/WebviewHost`               | Host and manage webviews           | ✅ Yes              |
| `core/GenericEditorProvider`     | Custom editor provider             | ✅ Yes              |
| `core/modes/`                    | Visualization mode implementations | ✅ Yes              |
| `extension.ts`                   | Extension entry point              | ✅ Yes              |

### Plugin Modules

| Module                    | Responsibility                  | Extends          |
| ------------------------- | ------------------------------- | ---------------- |
| `ObjectVisualizer`        | Salesforce Object visualization | `BaseVisualizer` |
| `ObjectParser`            | Parse .object-meta.xml          | `BaseParser`     |
| `ObjectRenderer`          | Render ERD diagrams             | `BaseRenderer`   |
| `FlowVisualizer`          | Flow visualization              | `BaseVisualizer` |
| `FlowParser`              | Parse .flow-meta.xml            | `BaseParser`     |
| `FlowRenderer`            | Render flow diagrams            | `BaseRenderer`   |
| `PermissionSetVisualizer` | Permission Set visualization    | `BaseVisualizer` |
| `PermissionSetParser`     | Parse .permissionset-meta.xml   | `BaseParser`     |
| `PermissionSetRenderer`   | Render permission tables        | `BaseRenderer`   |
| `FlexiPageVisualizer`     | Flexi Page visualization        | `BaseVisualizer` |
| `FlexiPageParser`         | Parse .flexipage-meta.xml       | `BaseParser`     |
| `FlexiPageRenderer`       | Render page layouts             | `BaseRenderer`   |

---

## Plugin System

### Plugin Discovery & Registration

```typescript
// salesforce-metadata-visualizer-plugins/src/index.ts
export function getAllPlugins(): IMetadataVisualizer<any>[] {
  return [
    new ObjectVisualizer(),
    new FlowVisualizer(),
    new PermissionSetVisualizer(),
    new FlexiPageVisualizer(),
  ];
}

// Extension loads and registers all plugins
const plugins = getAllPlugins();
plugins.forEach((plugin) => {
  pluginManager.registerPlugin(plugin);
  await plugin.initialize(platformContext);
});
```

### Plugin Metadata

```typescript
interface PluginMetadata {
  id: string; // 'salesforce-object'
  name: string; // 'Salesforce Object Visualizer'
  version: string; // '1.0.0'
  description: string; // Human-readable description
  filePatterns: string[]; // ['.object-meta.xml']
  icon?: string; // Icon identifier
  priority?: number; // Plugin selection priority
}
```

### Plugin Lifecycle

1. **Construction**: Plugin instantiated by plugins package
2. **Registration**: Added to PluginManager
3. **Initialization**: `initialize(platformContext)` called with platform access
4. **Active**: Ready to handle files via `canHandle()` and `visualize()`
5. **Disposal**: `dispose()` called on extension deactivation

---

## Platform Abstraction

### Why Platform Abstraction?

- ✅ **Portability**: Same core can run on VS Code, CLI, Web, Electron
- ✅ **Testability**: Mock implementations for unit testing
- ✅ **Flexibility**: Easy to add new platforms without changing core
- ✅ **Decoupling**: Core framework has ZERO direct dependencies on VS Code

### Abstraction Pattern

```
┌─────────────────────────────────────┐
│   Core Framework (Platform Free)    │
│  ┌─────────────────────────────┐   │
│  │  Uses IFileSystem Interface │   │
│  └─────────────┬───────────────┘   │
└────────────────┼───────────────────┘
                 │
        ┌────────┴────────┐
        │                 │
┌───────▼──────┐  ┌──────▼───────┐
│ VS Code      │  │ Node.js CLI  │
│ Adapter      │  │ Adapter      │
│ (vscode.fs)  │  │ (fs/promises)│
└──────────────┘  └──────────────┘
```

### Creating New Platform Adapter

To add a new platform (e.g., Web browser):

1. **Create adapter implementations**:

```typescript
// BrowserFileSystem.ts
export class BrowserFileSystem implements IFileSystem {
  async readFile(path: string): Promise<Result<string>> {
    const response = await fetch(path);
    const text = await response.text();
    return { success: true, data: text };
  }
  // ... implement other methods
}
```

2. **Create platform context factory**:

```typescript
export function createBrowserContext(): IPlatformContext {
  return {
    platformType: 'browser',
    fileSystem: new BrowserFileSystem(),
    logger: new BrowserLogger(),
    config: new BrowserConfigStore(),
    ui: new BrowserUIRenderer(),
    // ...
  };
}
```

3. **Initialize framework with new context**:

```typescript
const context = createBrowserContext();
const engine = new VisualizationEngine(pluginManager, context);
await engine.initialize();
```

No core framework changes needed! 🎉

---

## Key Design Patterns

### 1. Dependency Injection

Platform context is injected into plugins and core components:

```typescript
class VisualizationEngine {
  constructor(
    private pluginManager: PluginManager,
    private context: IPlatformContext // Injected!
  ) {}
}

await plugin.initialize(platformContext); // Injected!
```

### 2. Strategy Pattern

Visualization modes use strategy pattern:

```typescript
interface IVisualizerMode {
  showVisualization(html: string, editor: vscode.TextEditor): void;
}

class EasyMode implements IVisualizerMode {
  /* full-screen */
}
class ProCodeMode implements IVisualizerMode {
  /* side-by-side */
}

const mode = VisualizerModeFactory.createMode(VisualizationMode.PRO_CODE);
mode.showVisualization(html, editor);
```

### 3. Plugin Pattern

Extensible architecture via plugins:

```typescript
interface IMetadataVisualizer<TData> {
  metadata: PluginMetadata;
  canHandle(filePath: string): boolean;
  visualize(filePath: string): Promise<VisualizationResult>;
}

// Add new metadata type by implementing interface
class CustomVisualizer implements IMetadataVisualizer<CustomData> {}
```

### 4. Factory Pattern

Create platform-specific implementations:

```typescript
function createVSCodeContext(): IPlatformContext;
function createNodeContext(): IPlatformContext;
function createBrowserContext(): IPlatformContext;
```

### 5. Observer Pattern

Event-driven architecture for file changes, config updates:

```typescript
config.onDidChange((e) => {
  if (e.key === 'enabledPlugins') {
    reloadPlugins();
  }
});

ui.onDidChangeTheme((theme) => {
  updateWebviewTheme(theme);
});
```

### 6. Result/Either Pattern

Type-safe error handling without exceptions:

```typescript
type Result<T> = { success: true; data: T } | { success: false; error: Error };

const result = await parser.parse(filePath);
if (result.success) {
  console.log(result.data);
} else {
  console.error(result.error);
}
```

---

## Testing Strategy

### Unit Tests (Jest)

**Location**: `src/**/__tests__/*.test.ts`

**Framework Tests**:

```typescript
describe('PluginManager', () => {
  it('should register plugins', () => {
    const manager = new PluginManager();
    const plugin = new MockPlugin();

    manager.registerPlugin(plugin);

    expect(manager.getPluginById('mock')).toBe(plugin);
  });

  it('should find plugin for file', () => {
    const manager = new PluginManager();
    manager.registerPlugin(new ObjectVisualizer());

    const plugin = manager.findPluginForFile('Account.object-meta.xml');

    expect(plugin).toBeTruthy();
    expect(plugin.metadata.id).toBe('salesforce-object');
  });
});
```

**Run**: `npm run test` (in each package)

### Integration Tests (Mocha + @vscode/test-electron)

**Location**: `packages/vscode-extension/src/test/`

**Extension Tests**:

```typescript
suite('Extension Integration Tests', () => {
  test('Extension should activate', async () => {
    const ext = vscode.extensions.getExtension('salesforce.salesforce-metadata-visualizer-vscode');

    await ext.activate();

    assert.strictEqual(ext.isActive, true);
  });

  test('Commands should be registered', async () => {
    const commands = await vscode.commands.getCommands(true);

    assert.ok(commands.includes('salesforce-metadata.showVisualizer'));
  });
});
```

**Run**: `npm run test:integration`

### Test Coverage

- **Framework**: `npm run test -- --coverage`
- **Extension**: `npm run test -- --coverage`

Coverage reports in `coverage/` directory.

---

## Build & Deployment

### Development Build

```bash
# Root (builds all packages)
npm run build --workspaces

# Framework only
cd packages/framework
npm run build

# Extension only
cd packages/vscode-extension
npm run build
```

### Watch Mode

```bash
# Framework
cd packages/framework
npm run watch

# Extension
cd packages/vscode-extension
npm run watch
```

### Production Build

```bash
cd packages/vscode-extension
npm run package  # Creates .vsix file
```

### Verification

```bash
# Run all checks (lint + typecheck + test + build)
npm run verify
```

### VS Code Extension Packaging

```bash
cd packages/vscode-extension
npm run package
# Creates: salesforce-metadata-visualizer-vscode-2.0.0.vsix
```

### Publishing

```bash
# Framework to npm
cd packages/framework
npm publish

# Plugins to npm
cd ../../salesforce-metadata-visualizer-plugins
npm publish

# Extension to VS Code Marketplace
cd ../salesforce-metadata-visualizer/packages/vscode-extension
vsce publish
```

---

## Configuration

### User Settings (VS Code)

```json
{
  "salesforceMetadataVisualizer.enabledPlugins": ["*"],
  "salesforceMetadataVisualizer.defaultMode": "PRO_CODE",
  "salesforceMetadataVisualizer.autoPreview": true,
  "salesforceMetadataVisualizer.debug": false
}
```

### Extension Configuration

```typescript
const config = vscode.workspace.getConfiguration('salesforceMetadataVisualizer');
const enabledPlugins = config.get<string[]>('enabledPlugins', ['*']);
const defaultMode = config.get<string>('defaultMode', 'PRO_CODE');
```

---

## Performance Considerations

### 1. Debouncing

File change events are debounced (150ms) to prevent rapid re-renders:

```typescript
if (debounceTimer) clearTimeout(debounceTimer);
debounceTimer = setTimeout(() => showPreview(), 150);
```

### 2. Lazy Loading

Plugins are loaded on-demand, not upfront:

```typescript
const plugin = pluginManager.findPluginForFile(filePath);
if (plugin) await plugin.visualize(filePath);
```

### 3. Caching

Parsed metadata is cached to avoid re-parsing:

```typescript
private cache = new Map<string, TData>();

async parse(filePath: string) {
  if (this.cache.has(filePath)) {
    return this.cache.get(filePath);
  }
  const result = await this.doParse(filePath);
  this.cache.set(filePath, result);
  return result;
}
```

### 4. Webview Retention

Webviews retain context when hidden:

```typescript
vscode.window.createWebviewPanel(viewType, title, column, {
  retainContextWhenHidden: true, // Preserve state
});
```

---

## Debugging

### VS Code Debug Configuration

```json
{
  "name": "Run Extension",
  "type": "extensionHost",
  "request": "launch",
  "args": ["--extensionDevelopmentPath=${workspaceFolder}/packages/vscode-extension"],
  "outFiles": ["${workspaceFolder}/packages/vscode-extension/dist/**/*.js"],
  "preLaunchTask": "npm: build - vscode-extension"
}
```

### Debug Logging

Enable debug mode:

```typescript
const platformContext = createVSCodeContext({
  extensionContext: context,
  debug: true, // Enable verbose logging
});
```

View logs:

- **VS Code**: Output panel → "Metadata Visualizer"
- **Console**: Browser DevTools when webview is open

---

## Future Enhancements

### Planned Features

1. **CLI Tool**: Node.js adapter for command-line visualization
2. **Web Version**: Browser adapter for web-based IDE integration
3. **More Plugins**: Custom Objects, Apex Classes, LWC components
4. **Export Formats**: PDF, PNG, JSON schema export
5. **Collaborative Features**: Share visualizations via URL
6. **AI Integration**: Einstein GPT suggestions in visualizations

### Extensibility Points

- **New Platforms**: Implement `IPlatformContext` for any environment
- **New Plugins**: Extend `BaseVisualizer` for new metadata types
- **Custom Renderers**: Implement `IMetadataRenderer` for different output formats
- **Custom Parsers**: Implement `IMetadataParser` for non-XML sources

---

## Summary

This architecture provides:

- ✅ **100% Platform Independence**: Core framework runs anywhere
- ✅ **Clear Separation of Concerns**: Each layer has a single responsibility
- ✅ **Extensibility**: Easy to add new plugins and platforms
- ✅ **Type Safety**: Full TypeScript with strict mode
- ✅ **Testability**: Mockable interfaces for unit testing
- ✅ **Maintainability**: Well-organized monorepo structure
- ✅ **Performance**: Debouncing, caching, lazy loading
- ✅ **Developer Experience**: Hot reload, debugging, linting

The design allows the same visualization engine to run in:

- VS Code Extension ✅ (current)
- Node.js CLI ⏳ (future)
- Web Browser ⏳ (future)
- Electron App ⏳ (future)
- Any JavaScript environment ⏳ (future)

---

**Version**: 2.0.0  
**Last Updated**: October 2025  
**License**: MIT
