/**
 * In-Visualizer Editing Framework
 * 
 * This module provides an extensible framework for editing Salesforce metadata
 * directly from the visualizer, without needing to manually edit XML files.
 */

// Core interfaces and types
export { IMetadataEditor, EditResult, FormSchema, FormSchemaContext } from './core/IMetadataEditor';
export { EditorRegistry } from './core/EditorRegistry';
export { MetadataMutation, FieldMutation, ObjectMutation, AnyMutation, isFieldMutation, createFieldMutation } from './core/mutations';
export { ValidationResult, ValidationError, ValidationPatterns, validationSuccess, validationError, combineValidation } from './core/validation';

// Object editor implementation
export { ObjectEditor } from './object/ObjectEditor';


