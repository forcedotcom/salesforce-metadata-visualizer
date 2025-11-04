/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

/**
 * Salesforce Metadata Visualizer Framework SDK
 *
 * Public API for building metadata visualizers and previewers
 */

// Export types (from root index for convenience)
export * from './contracts/types';

// Export core contracts
export * from './contracts/core';

// Export component contracts
export * from './contracts/components';

// Export API contracts
export * from './contracts/api';

// Export legacy contracts (will be removed in Phase 2)
export * from './contracts/legacy';

// Export base classes
export * from './base/BaseMetadataPlugin'; // Base class for all plugins
export * from './base/BaseVisualizationPlugin'; // Base class for visualization plugins
export * from './base/BasePreviewPlugin'; // Base class for preview plugins
export * from './base/BaseVisualizer'; // Legacy - will be removed in Phase 2

// Export types
export * from './PluginContext';

// Export utilities (Logger and xmlParser stay in SDK - required by contracts)
export * from './utils/logger';
export * from './utils/xmlParser';
