/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: BSD-3-Clause
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 */
import * as vscode from 'vscode';
import { ChromeOptions } from './ChromeOptions';

/**
 * Interface that all mode implementations must implement
 *
 * Modes are responsible for:
 * - Wrapping plugin content with mode-specific chrome (toolbars, headers, footers)
 * - Defining ViewColumn (side panel vs full-screen)
 * - Providing mode-specific styles and scripts
 * - Defining webview panel options
 *
 * @example
 * ```typescript
 * export class CustomMode implements IVisualizerMode {
 *   applyChrome(pluginHTML: string, options: ChromeOptions): string {
 *     return `<html>...${pluginHTML}...</html>`;
 *   }
 *
 *   getViewColumn(): vscode.ViewColumn {
 *     return vscode.ViewColumn.Beside;
 *   }
 *
 *   getPanelOptions(): vscode.WebviewPanelOptions {
 *     return { enableScripts: true };
 *   }
 * }
 * ```
 */
export interface IVisualizerMode {
  /**
   * Apply mode-specific chrome (UI elements) around plugin content
   *
   * @param pluginHTML Pure visualization content from the plugin
   * @param options Configuration for chrome application
   * @returns Complete HTML document with mode-specific chrome
   */
  applyChrome(pluginHTML: string, options: ChromeOptions): string;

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

  /**
   * Optional: Get mode-specific CSS styles
   */
  getStyles?(): string;

  /**
   * Optional: Get mode-specific JavaScript
   */
  getScripts?(): string;
}
