/**
 * Salesforce Metadata Visualizer - Public API
 *
 * This module exports the core functionality of the Salesforce Metadata Visualizer
 * for use as a library in other VS Code extensions.
 */
export { PreviewManager } from './preview/PreviewManager';
export { DiagramGenerator } from './preview/DiagramGenerator';
export { FlowDiagramGenerator } from './preview/FlowDiagramGenerator';
export { FlexipagePreviewGenerator } from './preview/FlexipagePreviewGenerator';
export { ObjectParser } from './parser/ObjectParser';
export { FlowParser } from './parser/FlowParser';
export { FlexipageParser } from './parser/FlexipageParser';
export { PermissionSetParser } from './parser/PermissionSetParser';
export { PermissionSetWriter } from './writer/PermissionSetWriter';
export { MetadataVisualizerPanel } from './webview/MetadataVisualizerPanel';
export { ERDPanel } from './webview/ERDPanel';
export { PermissionSetPanel } from './webview/PermissionSetPanel';
export type { SalesforceField, SalesforceObject, SalesforceRelationship } from './parser/ObjectParser';
export type { FlowElement, FlowRule, FlowVariable, FlowChoice, FlowMetadata, SalesforceFlow } from './parser/FlowParser';
export type { PermissionSet, ObjectPermission, FieldPermission, FlowAccess, UserPermission } from './parser/PermissionSetParser';
export { activate, deactivate } from './extension';
//# sourceMappingURL=index.d.ts.map