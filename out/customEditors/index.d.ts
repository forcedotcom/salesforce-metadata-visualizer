/**
 * Custom Editors Module
 *
 * This module provides extensible custom editor support for Salesforce metadata types.
 * Custom editors replace the default text editor with rich visualizations and will
 * support in-place editing in future versions.
 *
 * Architecture:
 * - BaseReadonlyCustomEditorProvider: Abstract base class for all custom editors
 * - Type-specific providers (e.g., ObjectMetaXmlEditorProvider) for each metadata type
 *
 * Usage:
 * 1. Register providers in extension.ts activation
 * 2. Add corresponding contributions to package.json
 * 3. Suppress side-panel preview for types with custom editors
 */
export { BaseReadonlyCustomEditorProvider } from './base/BaseReadonlyCustomEditorProvider';
export { ObjectMetaXmlEditorProvider } from './ObjectMetaXmlEditorProvider';
export { FlowMetaXmlEditorProvider } from './FlowMetaXmlEditorProvider';
//# sourceMappingURL=index.d.ts.map