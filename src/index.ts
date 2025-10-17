/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

/**
 * Salesforce Metadata Visualizer - Public API
 *
 * This module exports the core functionality of the Salesforce Metadata Visualizer
 * for use as a library in other VS Code extensions.
 */

// Export core framework classes
export { PluginManager } from './core/PluginManager';
export { PreviewManager } from './core/PreviewManager';
export { initializeVisualizer } from './core/VisualizerInitializer';
export { GenericEditorProvider } from './core/GenericEditorProvider';

// Export SDK types and utilities
export * from './sdk';

// Export mode-related types
export { VisualizationMode } from './sdk/types/VisualizationMode';

// Type re-exports for convenience
export type { VisualizerContext } from './core/VisualizerInitializer';
