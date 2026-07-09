/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import * as vscode from 'vscode';

/**
 * Interface that all mode implementations must implement
 *
 * Modes are responsible for:
 * - Defining ViewColumn (side panel vs full-screen)
 * - Defining webview panel options
 */
export interface IVisualizerMode {
  /**
   * Get the VS Code view column for this mode
   * @returns ViewColumn indicating where the visualization should appear
   */
  getViewColumn(): vscode.ViewColumn;

  /**
   * Get webview panel options for this mode
   * @returns WebviewPanelOptions with mode-specific settings
   */
  getPanelOptions(): vscode.WebviewPanelOptions;
}
