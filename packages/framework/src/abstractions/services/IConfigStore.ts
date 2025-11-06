/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { ConfigValue } from '../types/ConfigValue';

/**
 * Configuration scope
 */
export enum ConfigScope {
  Global = 'global',
  Workspace = 'workspace',
  User = 'user',
}

/**
 * Platform-agnostic configuration store interface
 *
 * Different platforms implement this differently:
 * - VS Code: Uses vscode.workspace.getConfiguration()
 * - Node.js: Uses config files (.rc, .json)
 * - Browser: Uses localStorage/sessionStorage
 */
export interface IConfigStore {
  /**
   * Get configuration value
   */
  get<T extends ConfigValue>(key: string, defaultValue?: T): T | undefined;

  /**
   * Set configuration value
   */
  set(key: string, value: ConfigValue, scope?: ConfigScope): Promise<void>;

  /**
   * Check if configuration key exists
   */
  has(key: string): boolean;

  /**
   * Delete configuration key
   */
  delete(key: string, scope?: ConfigScope): Promise<void>;

  /**
   * Get all configuration keys with prefix
   */
  getSection(prefix: string): Record<string, ConfigValue>;

  /**
   * Watch for configuration changes
   */
  onDidChange(callback: (key: string, value: ConfigValue) => void): void;
}
