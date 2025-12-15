/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Version information resolved by framework
 *
 * This type represents the resolved API version information that the framework
 * passes to parsers. The framework resolves the version using a priority-based
 * strategy (File → Package → Project) before calling parser.parse().
 */
export interface VersionInfo {
  /**
   * Resolved API version (e.g., "58.0")
   */
  apiVersion: string;

  /**
   * Source of the version (file, package, or project)
   */
  source: 'file' | 'package' | 'project';
}
