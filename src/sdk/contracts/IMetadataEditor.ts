/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import * as vscode from 'vscode';
import { EditorContext } from '../types/VisualizationContext';
import { IMetadataParser, ValidationResult } from './IMetadataParser';
import { IMetadataRenderer } from './IMetadataRenderer';

/**
 * Contract for editing metadata (optional capability)
 */
export interface IMetadataEditor<TData> extends vscode.CustomTextEditorProvider {
  /**
   * Parser for the metadata type
   */
  readonly parser: IMetadataParser<TData>;

  /**
   * Renderer for visualization
   */
  readonly renderer: IMetadataRenderer<TData>;

  /**
   * Check if editing is supported for this data
   */
  canEdit(data: TData, context: EditorContext): boolean;

  /**
   * Render editor UI
   */
  renderEditor(data: TData, context: EditorContext): Promise<string>;

  /**
   * Validate changes before saving
   */
  validateChanges(original: TData, modified: TData): Promise<ValidationResult>;

  /**
   * Apply changes to the file
   */
  applyChanges(filePath: string, changes: any): Promise<void>;

  /**
   * Get edit history (optional)
   */
  getEditHistory?(filePath: string): Promise<EditHistoryEntry[]>;

  /**
   * Called when the custom editor is opened
   */
  resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken
  ): Promise<void>;
}

/**
 * Edit history entry
 */
export interface EditHistoryEntry {
  timestamp: Date;
  user: string;
  changes: string;
  filePath: string;
}
