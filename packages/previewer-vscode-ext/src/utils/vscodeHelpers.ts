/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import * as vscode from 'vscode';

/**
 * Get current VS Code theme
 */
export function getCurrentTheme(): 'light' | 'dark' {
  const theme = vscode.window.activeColorTheme;
  return theme.kind === vscode.ColorThemeKind.Light ? 'light' : 'dark';
}
