/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';

/**
 * VS Code configuration utility
 *
 * Provides a common utility for accessing VS Code workspace configuration
 * without directly using VS Code APIs throughout the extension code.
 */
export class VisualizerConfigStore {
  private static readonly CONFIG_SECTION = 'salesforce.metadataVisualizer';

  /**
   * Get configuration value
   */
  get<T = any>(key: string, defaultValue?: T): T | undefined {
    const config = vscode.workspace.getConfiguration(VisualizerConfigStore.CONFIG_SECTION);
    return config.get<T>(key, defaultValue as T);
  }
}
