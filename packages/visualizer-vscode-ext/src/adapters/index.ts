/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

/**
 * VS Code Platform Adapter
 *
 * This module provides VS Code-specific implementations of platform abstractions.
 * Use this when building VS Code extensions.
 */

// Export platform specific implementations
export * from './VisualizerFileSystem';
export * from './VisualizerLogger';
export * from './VisualizerConfigStore';
export * from './VisualizerUIRenderer';
export * from './VisualizerPluginProvider';

// Export platform context
export * from './VisualizerPlatformContext';
