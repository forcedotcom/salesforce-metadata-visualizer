/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Result of framework build operation
 */
export interface FrameworkBuildResult {
  /**
   * Whether the build was successful
   */
  success: boolean;

  /**
   * Path to the built framework directory
   */
  frameworkPath: string;

  /**
   * Whether a cached build was used
   */
  usedCache: boolean;

  /**
   * Build duration in milliseconds
   */
  buildDuration: number;

  /**
   * Framework version that was built
   */
  frameworkVersion: string;

  /**
   * Git commit hash of the framework
   */
  commitHash: string;

  /**
   * Error message if build failed
   */
  error?: string;

  /**
   * Build logs
   */
  logs: string[];
}
