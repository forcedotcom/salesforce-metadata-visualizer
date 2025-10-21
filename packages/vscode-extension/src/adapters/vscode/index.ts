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
 *
 * @example
 * ```typescript
 * import { createVSCodeContext } from 'salesforce-metadata-visualizer/adapters/vscode';
 * import { PluginManager } from 'salesforce-metadata-visualizer';
 *
 * export function activate(context: vscode.ExtensionContext) {
 *   const platformContext = createVSCodeContext({ extensionContext: context });
 *   const pluginManager = new PluginManager(platformContext);
 *   // ...
 * }
 * ```
 */

export * from './VSCodeFileSystem';
export * from './VSCodeLogger';
export * from './VSCodeConfigStore';
export * from './VSCodeUIRenderer';
export * from './createVSCodeContext';
