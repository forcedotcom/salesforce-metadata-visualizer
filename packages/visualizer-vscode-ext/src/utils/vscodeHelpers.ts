/**
 * Copyright (c) 2025, salesforce.com, inc.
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
}
