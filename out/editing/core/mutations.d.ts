import { SalesforceField } from '../../parser/ObjectParser';
/**
 * Base mutation interface
 */
export interface MetadataMutation {
    type: string;
    artifactType: string;
}
/**
 * Field mutation for Object metadata
 */
export interface FieldMutation extends MetadataMutation {
    type: 'field.add' | 'field.update' | 'field.delete';
    artifactType: 'object';
    objectName: string;
    field: SalesforceField;
    originalName?: string;
}
/**
 * Object-level mutations
 */
export type ObjectMutation = FieldMutation;
/**
 * Union of all supported mutations
 */
export type AnyMutation = ObjectMutation;
/**
 * Type guards
 */
export declare function isFieldMutation(mutation: MetadataMutation): mutation is FieldMutation;
/**
 * Helper to create a field mutation
 */
export declare function createFieldMutation(type: 'field.add' | 'field.update' | 'field.delete', objectName: string, field: SalesforceField, originalName?: string): FieldMutation;
//# sourceMappingURL=mutations.d.ts.map