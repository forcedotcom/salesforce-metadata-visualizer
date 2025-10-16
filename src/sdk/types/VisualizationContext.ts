import * as vscode from 'vscode';
import { VisualizationMode } from './VisualizationMode';

/**
 * Context provided to visualizers during rendering
 */
export interface VisualizationContext {
  /** Current file path */
  filePath: string;

  /** File name */
  fileName: string;

  /** Extension URI */
  extensionUri: vscode.Uri;

  /** Workspace URI */
  workspaceUri?: vscode.Uri;

  /** Webview panel */
  panel: vscode.WebviewPanel;

  /** VS Code extension context */
  extensionContext: vscode.ExtensionContext;

  /** Current theme */
  theme: 'light' | 'dark';

  /** Workspace configuration */
  config: vscode.WorkspaceConfiguration;
  
  /** 
   * Current rendering mode
   * 
   * ⚠️ IMPORTANT FOR PLUGIN DEVELOPERS:
   * This field is for framework use and informational purposes only.
   * Plugins should NOT use this field to branch rendering logic.
   * The framework will wrap your plugin's output with mode-specific chrome.
   * 
   * ✅ Correct: Always return the same pure visualization HTML
   * ❌ Wrong: Check context.mode and return different HTML
   * 
   * @see {@link VisualizationMode}
   */
  mode: VisualizationMode;

  /** Additional metadata */
  metadata?: Record<string, any>;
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
