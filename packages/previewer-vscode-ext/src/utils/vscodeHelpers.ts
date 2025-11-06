/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import * as vscode from 'vscode';

/**
 * Get current VS Code theme
 */
export function getCurrentTheme(): 'light' | 'dark' {
  const theme = vscode.window.activeColorTheme;
  return theme.kind === vscode.ColorThemeKind.Light ? 'light' : 'dark';
}
