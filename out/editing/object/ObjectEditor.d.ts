import * as vscode from 'vscode';
import { IMetadataEditor, EditResult, FormSchema, FormSchemaContext } from '../core/IMetadataEditor';
import { FieldMutation } from '../core/mutations';
import { ValidationResult } from '../core/validation';
import { SalesforceObject } from '../../parser/ObjectParser';
/**
 * Editor for Salesforce Object metadata files
 */
export declare class ObjectEditor implements IMetadataEditor<SalesforceObject, FieldMutation> {
    private parser;
    private builder;
    private objectParser;
    constructor();
    supports(uri: vscode.Uri): boolean;
    getArtifactType(): string;
    loadModel(uri: vscode.Uri): Promise<SalesforceObject>;
    validate(mutation: FieldMutation): ValidationResult;
    applyMutation(uri: vscode.Uri, mutation: FieldMutation): Promise<EditResult>;
    /**
     * Apply mutation for SFDX format (separate field files)
     */
    private applySFDXMutation;
    /**
     * Add field reference to object-meta.xml using template-based generation
     */
    private addFieldReferenceToObjectXml;
    /**
     * Generate field XML block using template (exact Salesforce format)
     * Element order matches Salesforce metadata API specification
     */
    private generateFieldXmlTemplate;
    /**
     * Update field reference in object-meta.xml using template approach
     */
    private updateFieldReferenceInObjectXml;
    /**
     * Remove field reference from object-meta.xml using template approach
     */
    private removeFieldReferenceFromObjectXml;
    /**
     * Apply mutation for classic format (inline fields)
     */
    private applyClassicMutation;
    /**
     * Add a new field to the object
     */
    private addField;
    /**
     * Update an existing field
     */
    private updateField;
    /**
     * Delete a field
     */
    private deleteField;
    /**
     * Build a field element in the correct format for XML serialization
     */
    private buildFieldElement;
    getFormSchema(context: FormSchemaContext): FormSchema;
    serialize(model: any): string;
    /**
     * Generate standalone field XML for SFDX format
     */
    private generateFieldXml;
    /**
     * Escape XML special characters
     */
    private escapeXml;
    /**
     * Create a backup of the file before modifying
     */
    private createBackup;
}
//# sourceMappingURL=ObjectEditor.d.ts.map