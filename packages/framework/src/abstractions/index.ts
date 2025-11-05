/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Platform Abstractions
 *
 * This module provides platform-agnostic interfaces that allow the framework
 * to work across different platforms (VS Code, Node.js, Browser) without
 * coupling to any specific platform APIs.
 */

// Core interfaces
export * from './IPlatformContext';
export * from './IFileSystem';
export * from './ILogger';
export * from './IConfigStore';
export * from './IUIRenderer';
export * from './IPluginProvider';

// Types
export * from './types/Platform';
