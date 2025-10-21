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
export { VisualizationEngine } from './core/VisualizationEngine';

// Note: Platform adapters have been moved to their respective platform packages:
// - VS Code adapter: packages/vscode-extension/src/adapters/
// - Node adapter: Can be added to a future CLI package
// - Browser adapter: Can be added to a future web package
//
// This keeps the framework 100% platform-agnostic with ZERO platform dependencies!

// Export SDK types and utilities
export * from './sdk';

// Export mode-related types
export { VisualizationMode } from './sdk/types/VisualizationMode';

// Type re-exports for convenience
export type { VisualizerContext } from './core/VisualizerInitializer';
