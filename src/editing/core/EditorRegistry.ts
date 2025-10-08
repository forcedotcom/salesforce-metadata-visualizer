import * as vscode from 'vscode';
import { IMetadataEditor } from './IMetadataEditor';
import { MetadataMutation } from './mutations';

/**
 * Registry for metadata editors
 * Manages multiple editor implementations and routes to the appropriate one
 */
export class EditorRegistry {
  private editors: IMetadataEditor[] = [];

  /**
   * Register a new metadata editor
   */
  register(editor: IMetadataEditor): void {
    this.editors.push(editor);
  }

  /**
   * Get the appropriate editor for a given URI
   */
  getEditor(uri: vscode.Uri): IMetadataEditor | undefined {
    return this.editors.find(editor => editor.supports(uri));
  }

  /**
   * Get editor by artifact type
   */
  getEditorByType(artifactType: string): IMetadataEditor | undefined {
    return this.editors.find(editor => editor.getArtifactType() === artifactType);
  }

  /**
   * Check if any editor supports the given URI
   */
  supports(uri: vscode.Uri): boolean {
    return this.editors.some(editor => editor.supports(uri));
  }

  /**
   * Apply a mutation using the appropriate editor
   */
  async applyMutation(uri: vscode.Uri, mutation: MetadataMutation): Promise<any> {
    const editor = this.getEditor(uri);
    if (!editor) {
      throw new Error(`No editor found for file: ${uri.fsPath}`);
    }

    // Validate first
    const validation = editor.validate(mutation);
    if (!validation.valid) {
      const errorMessages = validation.errors
        .filter((e: any) => e.severity === 'error')
        .map((e: any) => `${e.field}: ${e.message}`)
        .join(', ');
      throw new Error(`Validation failed: ${errorMessages}`);
    }

    // Apply the mutation
    return await editor.applyMutation(uri, mutation);
  }

  /**
   * Dispose all editors
   */
  dispose(): void {
    this.editors = [];
  }
}

