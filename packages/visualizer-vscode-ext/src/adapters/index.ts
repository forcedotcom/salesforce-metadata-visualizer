/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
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
