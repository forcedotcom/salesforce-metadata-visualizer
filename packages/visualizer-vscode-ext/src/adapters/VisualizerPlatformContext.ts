/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IPlatformContext } from '@salesforce/metadata-core-sdk';
import { VisualizerFileSystem } from './VisualizerFileSystem';
import { VisualizerLogger } from './VisualizerLogger';

/**
 * Options for creating VS Code platform context
 */
export interface VisualizerPlatformContextOptions {
  debug?: boolean;
}

/**
 * VS Code implementation of IPlatformContext
 *
 * This class provides VS Code specific implementations of all platform abstractions,
 * allowing the framework to run in VS Code without any direct dependencies on VS Code APIs.
 */
export class VisualizerPlatformContext implements IPlatformContext {
  public readonly fileSystem: VisualizerFileSystem;
  public readonly logger: VisualizerLogger;

  constructor(options: VisualizerPlatformContextOptions = {}) {
    const { debug = false } = options;

    // Initialize platform specific implementations
    this.fileSystem = new VisualizerFileSystem();
    this.logger = new VisualizerLogger(debug);
  }
}
