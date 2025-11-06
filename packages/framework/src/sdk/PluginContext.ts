/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Platform-agnostic context provided to plugins during operations
 *
 */
export interface PluginContext {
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
export interface EditorContext extends PluginContext {
  /** Whether editing is allowed */
  readOnly: boolean;

  /** Undo/redo support */
  undoRedoSupport: boolean;

  /** Validation on type */
  liveValidation: boolean;
}
