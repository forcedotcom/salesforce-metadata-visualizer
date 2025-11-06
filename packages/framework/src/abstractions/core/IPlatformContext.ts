/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IFileSystem } from '../services/IFileSystem';
import { ILogger } from '../services/ILogger';
import { IConfigStore } from '../services/IConfigStore';
import { IUIRenderer } from '../services/IUIRenderer';
import { IVisualizerPluginProvider } from '../providers/IVisualizerPluginProvider';
import { IPreviewerPluginProvider } from '../providers/IPreviewerPluginProvider';
import { PlatformType } from '../types/PlatformType';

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
   * Visualizer plugin provider (optional)
   * Provides visualizer plugin instances from platform-specific sources
   *
   * Visualizer extension provides this.
   * Previewer extension does not provide this.
   */
  readonly visualizerPluginProvider?: IVisualizerPluginProvider;

  /**
   * Previewer plugin provider (optional)
   * Provides previewer plugin instances from platform-specific sources
   *
   * Previewer extension provides this.
   * Visualizer extension does not provide this.
   */
  readonly previewerPluginProvider?: IPreviewerPluginProvider;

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
