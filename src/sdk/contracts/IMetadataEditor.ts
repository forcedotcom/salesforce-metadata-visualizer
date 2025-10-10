import { EditorContext } from '../types/VisualizationContext';
import { ValidationResult } from './IMetadataParser';

/**
 * Contract for editing metadata (optional capability)
 */
export interface IMetadataEditor<TData> {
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

