/**
 * Salesforce Metadata Visualizer SDK
 * 
 * This SDK provides contracts, utilities, and base classes for building
 * metadata visualizer plugins.
 * 
 * @packageDocumentation
 */

// ============================================================================
// Contracts
// ============================================================================
export * from './contracts/IMetadataVisualizer';
export * from './contracts/IMetadataParser';
export * from './contracts/IVisualizationRenderer';
export * from './contracts/IMetadataEditor';

// ============================================================================
// Services
// ============================================================================
export * from './services/IMetadataService';

// ============================================================================
// Types
// ============================================================================
export * from './types/VisualizationContext';

// ============================================================================
// Base Classes
// ============================================================================
export * from './base/BaseVisualizer';
export * from './base/BaseParser';
export * from './base/BaseRenderer';

// ============================================================================
// Utilities
// ============================================================================
export * from './utils/xmlParser';
export * from './utils/htmlBuilder';
export * from './utils/logger';
export * from './utils/vscodeHelpers';

// ============================================================================
// SDK Version
// ============================================================================
export const SDK_VERSION = '2.0.0';

/**
 * SDK Information
 */
export const SDK_INFO = {
  name: '@salesforce/metadata-visualizer-sdk',
  version: SDK_VERSION,
  description: 'SDK for building Salesforce Metadata Visualizer plugins'
};

