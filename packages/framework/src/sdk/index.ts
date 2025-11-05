/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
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

// Export types
export * from './types/VisualizationContext';

// Export utilities
export * from './utils/logger';
export * from './utils/xmlParser';
export * from './utils/htmlBuilder';
