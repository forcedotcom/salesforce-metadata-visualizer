/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

/**
 * Salesforce Metadata Visualizer Framework SDK
 *
 * Public API for building metadata visualizers
 */

// Export all contracts/interfaces
export * from './contracts/IMetadataVisualizer';
export * from './contracts/IMetadataParser';
export * from './contracts/IMetadataRenderer';
export * from './contracts/IMetadataEditor';
export * from './contracts/IMetadataApi';

// Export base classes
export * from './base/BaseVisualizer';
export * from './base/BaseParser';
export * from './base/BaseRenderer';

// Export types
export * from './types/VisualizationContext';
export * from './types/VisualizationMode';

// Export utilities
export * from './utils/logger';
export * from './utils/vscodeHelpers';
export * from './utils/xmlParser';
export * from './utils/htmlBuilder';
