/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { Logger } from '../../utils/logger';
import { ValidationResult } from '../types/parser';
import { DocumentContent } from '../types/editor';
import { EditorContext } from '../../PluginContext';
import { IMetadataParser } from './IMetadataParser';
import { IMetadataRenderer } from './IMetadataRenderer';

/**
 * Contract for editing metadata files
 *
 * Provides functionality to:
 * - Check if metadata can be edited
 * - Render an editor UI
 * - Validate changes before applying
 * - Apply changes to metadata files
 */
export interface IMetadataEditor<TData> {
  /**
   * Logger instance for debugging and tracking
   */
  readonly logger: Logger;

  /**
   * Parser for reading metadata
   */
  readonly parser: IMetadataParser<TData>;

  /**
   * Renderer for displaying metadata in editor
   */
  readonly renderer: IMetadataRenderer<TData>;

  /**
   * Check if the given metadata can be edited
   *
   * @param data The parsed metadata to check
   * @param context The editor context
   * @returns true if editable, false otherwise
   */
  canEdit(data: TData, context: EditorContext): boolean;

  /**
   * Render the editor UI for the given document
   *
   * @param document The document to edit
   * @param editorContext Context for the editor
   * @returns HTML string for the editor UI
   */
  renderEditor(document: DocumentContent, editorContext: EditorContext): Promise<string>;

  /**
   * Validate changes before applying them
   *
   * @param original The original metadata
   * @param modified The modified metadata
   * @returns Validation result with errors and warnings
   */
  validateChanges(original: TData, modified: TData): Promise<ValidationResult>;

  /**
   * Apply changes to the metadata file
   *
   * @param filePath Path to the file to update
   * @param changes The changes to apply
   */
  applyChanges(filePath: string, changes: any): Promise<void>;
}
