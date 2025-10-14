import * as vscode from 'vscode';
import { IMetadataService } from '../services/IMetadataService';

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

  /** Additional metadata */
  metadata?: Record<string, any>;

  /** 
   * Salesforce metadata service
   * Provides access to org metadata via abstraction layer
   * May be undefined if no metadata source available
   */
  metadataService?: IMetadataService;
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

