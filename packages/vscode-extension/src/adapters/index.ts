/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * VS Code Platform Adapter
 *
 * This module provides VS Code-specific implementations of platform abstractions.
 * Use this when building VS Code extensions.
 *
 * @example Class-based approach (recommended)
 * ```typescript
 * import { VSCodePlatformContext } from './adapters';
 * import { PluginManager } from 'salesforce-metadata-visualizer';
 *
 * export function activate(context: vscode.ExtensionContext) {
 *   const platformContext = new VSCodePlatformContext({
 *     extensionContext: context,
 *     debug: false
 *   });
 *   const pluginManager = new PluginManager(platformContext);
 *   // ...
 * }
 * ```
 *
 * @note The factory function createVSCodeContext has been removed.
 *       Use the class-based VSCodePlatformContext instead.
 */

// Export platform-specific implementations
export * from './VSCodeFileSystem';
export * from './VSCodeLogger';
export * from './VSCodeConfigStore';
export * from './VSCodeUIRenderer';
export * from './VSCodePluginProvider';

// Export platform context (class-based - recommended)
export * from './VSCodePlatformContext';

// No factory function export (removed)
