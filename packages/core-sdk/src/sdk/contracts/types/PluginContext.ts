/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { ILogger } from '../../../abstractions/services/ILogger';
import { IFileSystem } from '../../../abstractions/services/IFileSystem';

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

  /** File system operations */
  fileSystem: IFileSystem;
}
