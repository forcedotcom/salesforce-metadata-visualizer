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
  originalName?: string; // For rename operations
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
export function isFieldMutation(mutation: MetadataMutation): mutation is FieldMutation {
  return mutation.artifactType === 'object' && 
         (mutation.type === 'field.add' || mutation.type === 'field.update' || mutation.type === 'field.delete');
}

/**
 * Helper to create a field mutation
 */
export function createFieldMutation(
  type: 'field.add' | 'field.update' | 'field.delete',
  objectName: string,
  field: SalesforceField,
  originalName?: string
): FieldMutation {
  return {
    type,
    artifactType: 'object',
    objectName,
    field,
    originalName
  };
}


