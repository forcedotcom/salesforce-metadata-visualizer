/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { PreviewCommandOptions, PreviewCliCommand } from '../types/cli';

/**
 * CLI Adapter for SF CLI Integration
 *
 * Provides the interface for runtimes to expose their underlying
 * CLI commands, enabling SF CLI to orchestrate preview servers.
 *
 * This adapter exists as a separate concern from IComponentRuntime
 * to maintain separation between:
 * - Runtime management (programmatic server control, configuration)
 * - CLI integration (shell command generation)
 *
 * Design Rationale:
 * - Composition over inheritance (runtime HAS-A cli adapter)
 * - Interface Segregation (clients use what they need)
 * - Single Responsibility (adapter only knows shell commands)
 * - Port configuration stays with runtime (runtime owns server config)
 *
 * @example
 * ```typescript
 * class ReactCliAdapter implements IPreviewCliAdapter {
 *   readonly type = 'react';
 *
 *   getCliCommand(options: PreviewCommandOptions): PreviewCliCommand {
 *     return {
 *       command: 'npm',
 *       args: ['run', 'dev'],
 *       cwd: options.workspaceRoot,
 *     };
 *   }
 * }
 * ```
 */
export interface IPreviewCliAdapter {
  /**
   * Runtime type identifier (must match IComponentRuntime.id)
   */
  readonly type: string;

  /**
   * Generate the CLI command for starting the preview server
   *
   * @param options - Configuration options for the command
   * @returns CLI command structure
   */
  getCliCommand(options: PreviewCommandOptions): PreviewCliCommand;
}
