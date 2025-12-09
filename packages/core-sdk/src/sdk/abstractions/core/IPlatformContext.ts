/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IFileSystem } from '../services/IFileSystem';
import { ILogger } from '../services/ILogger';

/**
 * Platform context provides all platform-specific services
 *
 * This is the main interface that ties together all platform abstractions.
 * Each platform (VS Code, Node, Browser) provides its own implementation.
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
   * Base path for React builds
   *
   * Platform provides the base path where React builds are located.
   * Framework constructs full path: {reactBuildsBasePath}/{pluginId}/ui/
   *
   * Example: "/path/to/extension/plugins" or "/path/to/dist/plugins"
   * Framework will construct: "/path/to/extension/plugins/{pluginId}/ui"
   */
  readonly reactBuildsBasePath: string;
}
