/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { ILogger } from '../../../abstractions/services/ILogger';

/**
 * Platform-agnostic context provided to plugins during rendering
 */
export interface PluginContext {
  /** Current file path (absolute) */
  filePath: string;

  /** File name (without path) */
  fileName: string;

  /** Logger instance */
  logger: ILogger;

  /** Workspace configuration (generic key-value pairs) */
  config: Record<string, any>;

  /**
   * Platform-specific data
   *
   * Platforms can attach their own context here.
   * Includes fileSystem, workspaceUri, extensionUri, etc. as needed.
   */
  platformData?: Record<string, any>;
}
