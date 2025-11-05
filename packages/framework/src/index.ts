/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: BSD-3-Clause
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 */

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
