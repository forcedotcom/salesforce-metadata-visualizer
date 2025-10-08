import * as vscode from 'vscode';
import { ValidationResult } from './validation';
import { MetadataMutation } from './mutations';
/**
 * Result of applying an edit operation
 */
export interface EditResult {
    success: boolean;
    message?: string;
    error?: string;
    updatedModel?: any;
}
/**
 * JSON Schema for dynamic form generation in webview
 */
export interface FormSchema {
    type: 'object';
    properties: {
        [key: string]: {
            type: string;
            title: string;
            description?: string;
            enum?: any[];
            default?: any;
            required?: boolean;
            [key: string]: any;
        };
    };
    required?: string[];
}
/**
 * Context for getting form schema
 */
export interface FormSchemaContext {
    operation: 'add' | 'update' | 'delete';
    artifactType: string;
    elementKey?: string;
    metadata?: any;
}
/**
 * Generic interface for metadata editors
 * Extensible to support Objects, Flows, Flexipages, etc.
 */
export interface IMetadataEditor<TModel = any, TMutation extends MetadataMutation = MetadataMutation> {
    /**
     * Check if this editor supports the given file
     */
    supports(uri: vscode.Uri): boolean;
    /**
     * Get the artifact type (e.g., 'object', 'flow', 'flexipage')
     */
    getArtifactType(): string;
    /**
     * Load the metadata model from file
     */
    loadModel(uri: vscode.Uri): Promise<TModel>;
    /**
     * Apply a mutation to the metadata
     */
    applyMutation(uri: vscode.Uri, mutation: TMutation): Promise<EditResult>;
    /**
     * Validate a mutation before applying
     */
    validate(mutation: TMutation): ValidationResult;
    /**
     * Get JSON schema for form generation in webview
     */
    getFormSchema(context: FormSchemaContext): FormSchema;
    /**
     * Serialize model back to XML/text format
     */
    serialize(model: TModel): string;
}
//# sourceMappingURL=IMetadataEditor.d.ts.map