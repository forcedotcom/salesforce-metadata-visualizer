import * as vscode from 'vscode';
import { IMetadataEditor } from './IMetadataEditor';
import { MetadataMutation } from './mutations';
/**
 * Registry for metadata editors
 * Manages multiple editor implementations and routes to the appropriate one
 */
export declare class EditorRegistry {
    private editors;
    /**
     * Register a new metadata editor
     */
    register(editor: IMetadataEditor): void;
    /**
     * Get the appropriate editor for a given URI
     */
    getEditor(uri: vscode.Uri): IMetadataEditor | undefined;
    /**
     * Get editor by artifact type
     */
    getEditorByType(artifactType: string): IMetadataEditor | undefined;
    /**
     * Check if any editor supports the given URI
     */
    supports(uri: vscode.Uri): boolean;
    /**
     * Apply a mutation using the appropriate editor
     */
    applyMutation(uri: vscode.Uri, mutation: MetadataMutation): Promise<any>;
    /**
     * Dispose all editors
     */
    dispose(): void;
}
//# sourceMappingURL=EditorRegistry.d.ts.map