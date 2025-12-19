/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Platform Abstractions
 *
 * This module provides platform-agnostic interfaces that allow plugins and framework
 * to work across different platforms (VS Code, Node.js, Browser) without
 * coupling to any specific platform APIs.
 */

// Core platform context
export * from './core/index.js';

// Platform service interfaces
export * from './services/index.js';

// Shared types
export * from './types/index.js';
