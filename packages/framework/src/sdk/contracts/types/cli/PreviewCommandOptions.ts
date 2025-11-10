/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Options for generating a preview CLI command
 */
export interface PreviewCommandOptions {
  /**
   * Path to the file being previewed
   */
  filePath: string;

  /**
   * Root directory of the workspace/project
   */
  workspaceRoot: string;

  /**
   * Optional target Salesforce org (for LWC and similar)
   */
  targetOrg?: string;

  /**
   * Optional custom port number
   */
  port?: number;

  /**
   * Component name extracted from file path
   */
  componentName?: string;
}

