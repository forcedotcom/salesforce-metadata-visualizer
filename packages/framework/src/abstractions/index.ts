/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: BSD-3-Clause
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 */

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
