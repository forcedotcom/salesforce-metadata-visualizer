/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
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

// Export core framework classes (platform-agnostic only)
export { PluginManager } from './core/PluginManager';
export { VisualizationEngine, VisualizationResult } from './core/VisualizationEngine';
export { PreviewEngine, PreviewResult } from './core/PreviewEngine';

// Export SDK types and utilities
export * from './sdk';

// Export framework utilities (moved outside SDK)
export * from './utils/htmlBuilder';
export * from './utils/pluginGuards';

// Export telemetry interfaces (platform-agnostic)
export * from './telemetry';
