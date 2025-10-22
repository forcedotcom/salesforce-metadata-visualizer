/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

/**
 * Platform-agnostic context provided to visualizers during rendering
 *
 * This interface is 100% platform-agnostic. For platform-specific contexts,
 * extend this interface in your platform adapter (e.g., VSCodeVisualizationContext).
 *
 * Platform-specific properties (like display modes, UI panels, etc.) should be
 * placed in the `platformData` field.
 */
export interface VisualizationContext {
  /** Current file path (absolute) */
  filePath: string;

  /** File name (without path) */
  fileName: string;

  /** Extension URI (as string, e.g., file:///path/to/extension) */
  extensionUri: string;

  /** Workspace URI (as string, e.g., file:///path/to/workspace) */
  workspaceUri?: string;

  /** Current theme */
  theme: 'light' | 'dark';

  /** Workspace configuration (generic key-value pairs) */
  config: Record<string, any>;

  /** Additional metadata */
  metadata?: Record<string, any>;

  /**
   * Platform-specific data
   *
   * Platforms can attach their own context here.
   *
   * @example VS Code
   * ```typescript
   * platformData: {
   *   mode: VisualizationMode.PRO_CODE,
   *   panel: vscode.WebviewPanel,
   *   extensionContext: vscode.ExtensionContext,
   *   extensionUri: vscode.Uri,
   *   workspaceUri: vscode.Uri
   * }
   * ```
   *
   * @example CLI
   * ```typescript
   * platformData: {
   *   outputFormat: 'svg' | 'png' | 'html',
   *   outputStream: NodeJS.WriteStream,
   *   cliOptions: CliOptions
   * }
   * ```
   */
  platformData?: Record<string, any>;
}

/**
 * Context for editing metadata
 */
export interface EditorContext extends VisualizationContext {
  /** Whether editing is allowed */
  readOnly: boolean;

  /** Undo/redo support */
  undoRedoSupport: boolean;

  /** Validation on type */
  liveValidation: boolean;
}

/**
 * Options for rendering
 */
export interface RenderOptions {
  theme?: 'light' | 'dark';
  width?: number;
  height?: number;
  interactive?: boolean;
  readOnly?: boolean;
  [key: string]: any;
}
