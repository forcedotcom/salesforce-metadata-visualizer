/**
 * Copyright (c) 2026, Salesforce, Inc.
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
}
