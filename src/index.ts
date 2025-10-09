/**
 * Salesforce Metadata Visualizer - Public API
 * 
 * This module exports the core functionality of the Salesforce Metadata Visualizer
 * for use as a library in other VS Code extensions.
 */

// Export main classes
export { PreviewManager } from './preview/PreviewManager';
export { DiagramGenerator } from './preview/DiagramGenerator';
export { FlowDiagramGenerator } from './preview/FlowDiagramGenerator';
export { FlexipagePreviewGenerator } from './preview/FlexipagePreviewGenerator';

// Export parsers
export { ObjectParser } from './parser/ObjectParser';
export { FlowParser } from './parser/FlowParser';
export { FlexipageParser } from './parser/FlexipageParser';
export { PermissionSetParser } from './parser/PermissionSetParser';

// Export writers
export { PermissionSetWriter } from './writer/PermissionSetWriter';
export { FlexipageWriter } from './writer/FlexipageWriter';

// Export webview panels
export { MetadataVisualizerPanel } from './webview/MetadataVisualizerPanel';
export { ERDPanel } from './webview/ERDPanel';
export { PermissionSetPanel } from './webview/PermissionSetPanel';

// Export types from ObjectParser
export type {
  SalesforceField,
  SalesforceObject,
  SalesforceRelationship
} from './parser/ObjectParser';

// Export types from FlowParser
export type {
  FlowElement,
  FlowRule,
  FlowVariable,
  FlowChoice,
  FlowMetadata,
  SalesforceFlow
} from './parser/FlowParser';

// Export types from PermissionSetParser
export type {
  PermissionSet,
  ObjectPermission,
  FieldPermission,
  FlowAccess,
  UserPermission
} from './parser/PermissionSetParser';

// Re-export extension activation functions for standalone usage
export { activate, deactivate } from './extension';
