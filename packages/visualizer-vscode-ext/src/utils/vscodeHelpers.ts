/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import * as vscode from 'vscode';

/**
 * VS Code helper utilities
 */
export class VSCodeHelpers {
  /**
   * Get current theme kind
   */
  static getCurrentTheme(): 'light' | 'dark' {
    const theme = vscode.window.activeColorTheme;
    return theme.kind === vscode.ColorThemeKind.Light ? 'light' : 'dark';
  }

  /**
   * Find files in workspace
   */
  static async findFiles(pattern: string, exclude?: string): Promise<vscode.Uri[]> {
    return await vscode.workspace.findFiles(pattern, exclude || '**/node_modules/**');
  }

  /**
   * Get workspace folders
   */
  static getWorkspaceFolders(): readonly vscode.WorkspaceFolder[] | undefined {
    return vscode.workspace.workspaceFolders;
  }

  /**
   * Get workspace configuration
   */
  static getConfiguration(section?: string): vscode.WorkspaceConfiguration {
    return vscode.workspace.getConfiguration(section);
  }

  /**
   * Show information message
   */
  static showInfo(message: string, ...items: string[]): Thenable<string | undefined> {
    return vscode.window.showInformationMessage(message, ...items);
  }

  /**
   * Show warning message
   */
  static showWarning(message: string, ...items: string[]): Thenable<string | undefined> {
    return vscode.window.showWarningMessage(message, ...items);
  }

  /**
   * Show error message
   */
  static showError(message: string, ...items: string[]): Thenable<string | undefined> {
    return vscode.window.showErrorMessage(message, ...items);
  }

  /**
   * Get active text editor
   */
  static getActiveEditor(): vscode.TextEditor | undefined {
    return vscode.window.activeTextEditor;
  }

  /**
   * Open file in editor
   */
  static async openFile(
    uri: vscode.Uri,
    viewColumn?: vscode.ViewColumn
  ): Promise<vscode.TextEditor> {
    const document = await vscode.workspace.openTextDocument(uri);
    return await vscode.window.showTextDocument(document, viewColumn);
  }

  /**
   * Get the appropriate ViewColumn for the visualizer webview
   * - Reuse the rightmost column if it is empty or contains ONLY visualizer webviews.
   * - Create a new column to the right if the rightmost column contains any other tabs.
   *
   * This implementation dynamically checks the existing tab groups and their content types
   * without relying on hardcoded index mappings.
   *
   * @param visualizerViewType The viewType identifier for the visualizer webview
   */
  static getViewColumnForVisualizer(visualizerViewType: string): vscode.ViewColumn {
    const tabGroups = vscode.window.tabGroups.all;

    // If no groups exist, start at Column 1
    if (tabGroups.length === 0) {
      return vscode.ViewColumn.One;
    }

    // Sort groups by their viewColumn to ensure we find the true rightmost group
    // (vscode.window.tabGroups.all is usually sorted, but explicit sorting is safer)
    const sortedGroups = [...tabGroups].sort((a, b) => {
      return (a.viewColumn || 0) - (b.viewColumn || 0);
    });

    const rightmostGroup = sortedGroups[sortedGroups.length - 1];
    const rightmostViewColumn = rightmostGroup.viewColumn || vscode.ViewColumn.One;

    // Check if the rightmost group contains any tabs that are NOT our visualizer
    const hasNonVisualizerTabs = rightmostGroup.tabs.some((tab) => {
      // If it's a webview, check if the viewType matches ours
      if (tab.input instanceof vscode.TabInputWebview) {
        return tab.input.viewType !== visualizerViewType;
      }
      // Any other tab type (TextEditor, CustomEditor, etc.) is considered "non-visualizer"
      return true;
    });

    if (hasNonVisualizerTabs) {
      // If there are other tabs, we must not disturb them. Open in a NEW column to the right.
      // Passing (currentColumn + 1) instructs VS Code to create a new column adjacent to it.
      return (rightmostViewColumn + 1) as vscode.ViewColumn;
    }

    // If the group is empty or only contains our visualizer, reuse it.
    return rightmostViewColumn;
  }
}
