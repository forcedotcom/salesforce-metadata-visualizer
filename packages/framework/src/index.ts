/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

/**
 * Salesforce Metadata Visualizer - Public API
 *
 * This module exports the core functionality of the Salesforce Metadata Visualizer
 * for use as a library in other applications.
 *
 * Platform-agnostic - works with VS Code, Node.js, and other platforms
 */

// Export platform abstractions (interfaces only - NO implementations)
export * from './abstractions';
export type { IPlatformContext } from './abstractions/IPlatformContext';

// Export core framework classes (platform-agnostic only)
export { PluginManager } from './core/PluginManager';
export { VisualizationEngine, VisualizationResult } from './core/VisualizationEngine';

// Export SDK types and utilities
export * from './sdk';

// Export framework utilities (moved outside SDK)
export * from './utils/htmlBuilder';
export * from './utils/pluginGuards';
