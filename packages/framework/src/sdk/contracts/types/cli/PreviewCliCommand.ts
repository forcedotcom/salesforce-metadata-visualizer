/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * CLI command representation
 */
export interface PreviewCliCommand {
  /**
   * Command to execute (e.g., 'npm', 'sf')
   */
  command: string;

  /**
   * Command arguments
   */
  args: string[];

  /**
   * Working directory for command execution
   */
  cwd?: string;
}

