/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IFileSystem } from './IFileSystem';
import { ILogger } from './ILogger';
import { IConfigStore } from './IConfigStore';
import { IUIRenderer } from './IUIRenderer';
import { IPluginProvider } from './IPluginProvider';
import { PlatformType } from './types/Platform';

/**
 * Platform context provides all platform-specific services
 *
 * This is the main interface that ties together all platform abstractions.
 * Each platform (VS Code, Node, Browser) provides its own implementation.
 *
 * @example
 * ```typescript
 * // VS Code
 * const context = createVSCodeContext(extensionContext);
 *
 * // Node.js CLI
 * const context = createNodeContext({ workingDir: process.cwd() });
 *
 * // Browser
 * const context = createBrowserContext({ baseUrl: 'https://api.example.com' });
 * ```
 */
export interface IPlatformContext {
  /**
   * Platform type
   */
  readonly platformType: PlatformType;

  /**
   * File system operations
   */
  readonly fileSystem: IFileSystem;

  /**
   * Logging
   */
  readonly logger: ILogger;

  /**
   * Configuration storage
   */
  readonly config: IConfigStore;

  /**
   * UI rendering (may be null for headless platforms)
   */
  readonly ui: IUIRenderer | null;

  /**
   * Plugin provider
   * Provides plugin instances from platform-specific sources
   */
  readonly pluginProvider: IPluginProvider;

  /**
   * Platform-specific storage path
   */
  readonly storagePath: string;

  /**
   * Platform-specific global storage path
   */
  readonly globalStoragePath: string;

  /**
   * Extension/app version
   */
  readonly version: string;

  /**
   * Platform-specific context data
   * Can be used to store platform-specific objects (like vscode.ExtensionContext)
   */
  readonly platformData: Record<string, unknown>;

  /**
   * Dispose platform resources
   */
  dispose(): void;
}
