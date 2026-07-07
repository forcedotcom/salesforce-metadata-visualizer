/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IFileSystem } from '../services/IFileSystem.js';
import { ILogger } from '../services/ILogger.js';
import { ITelemetry } from '../services/ITelemetry.js';

/**
 * Platform context provides all platform specific services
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
   * Telemetry (metrics/events)
   */
  readonly telemetry: ITelemetry;

  /**
   * Optional plugin settings from user configuration.
   * Used to pass feature flags (e.g., plugin enable/disable) to the plugins repo.
   */
  readonly pluginSettings?: Record<string, unknown>;

  /**
   * Base path for React builds
   *
   * Platform provides the base path where React builds are located.
   * Framework constructs full path: {reactBuildsBasePath}/{pluginId}/ui/
   *
   * Example: "{PathToExtensionRoot}plugins"
   * Framework will construct: "{PathToExtensionRoot}/{pluginId}/ui"
   */
  readonly reactBuildsBasePath: string;
}
