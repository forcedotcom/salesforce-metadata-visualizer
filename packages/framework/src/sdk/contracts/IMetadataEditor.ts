/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import { EditorContext } from '../types/VisualizationContext';
import { Logger } from '../utils/logger';
import { IMetadataParser, ValidationResult } from './IMetadataParser';
import { IMetadataRenderer } from './IMetadataRenderer';

/**
 * Document content (platform-agnostic)
 */
export interface DocumentContent {
  /** File path */
  filePath: string;
  /** Document content as string */
  content: string;
  /** Language ID (e.g., 'xml', 'json') */
  languageId?: string;
  /** Is document modified? */
  isDirty?: boolean;
}

/**
 * Contract for editing metadata (optional capability)
 *
 * Platform-agnostic interface for metadata editors.
 * Platforms should convert their document types to DocumentContent.
 */
export interface IMetadataEditor<TData> {
  readonly logger: Logger;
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
   *
   * @param document - Platform-agnostic document content
   * @param context - Editor context
   */
  renderEditor(document: DocumentContent, context: EditorContext): Promise<string>;

  /**
   * Validate changes before saving
   */
  validateChanges(original: TData, modified: TData): Promise<ValidationResult>;

  /**
   * Apply changes to the file
   */
  applyChanges(filePath: string, changes: any): Promise<void>;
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
