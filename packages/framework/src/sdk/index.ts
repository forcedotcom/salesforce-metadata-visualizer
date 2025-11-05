/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: BSD-3-Clause
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 */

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
