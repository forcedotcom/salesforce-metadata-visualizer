/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IFileSystem } from '../services/IFileSystem';
import { ILogger } from '../services/ILogger';
import { IConfigStore } from '../services/IConfigStore';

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
   * Platform-specific context data
   * Can be used to store platform-specific objects (like vscode.ExtensionContext)
   * Plugins access platform services (like fileSystem) through this.
   */
  readonly platformData: Record<string, unknown>;
}
