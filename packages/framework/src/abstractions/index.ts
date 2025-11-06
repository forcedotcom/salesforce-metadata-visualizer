/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

/**
 * Platform Abstractions
 *
 * This module provides platform-agnostic interfaces that allow the framework
 * to work across different platforms (VS Code, Node.js, Browser) without
 * coupling to any specific platform APIs.
 *
 * Structure:
 * - core/ - Core platform context interface
 * - services/ - Platform service interfaces (FileSystem, Logger, Config, UI)
 * - providers/ - Plugin provider interfaces
 * - types/ - Shared types
 */

// Core context
export * from './core';

// Platform services
export * from './services';

// Plugin providers
export * from './providers';

// Shared types
export * from './types';
