/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import * as path from 'path';

/**
 * Tree item representing a file that supports preview
 */
export class PreviewerTreeItem extends vscode.TreeItem {
  constructor(
    public readonly uri: vscode.Uri,
    public readonly fileType: string,
    public readonly collapsibleState: vscode.TreeItemCollapsibleState = vscode
      .TreeItemCollapsibleState.None
  ) {
    super(uri, collapsibleState);

    this.resourceUri = uri;
    this.tooltip = uri.fsPath;
    this.description = path.dirname(uri.fsPath).split(path.sep).slice(-2).join('/');

    // Set icon based on file type
    this.iconPath = new vscode.ThemeIcon(
      this.getIconForFileType(fileType),
      new vscode.ThemeColor('charts.blue')
    );

    // Set context value for menus
    this.contextValue = `previewerFile:${fileType}`;

    // Make it clickable
    this.command = {
      command: 'salesforce-previewer.openPreviewFromExplorer',
      title: 'Open Preview',
      arguments: [uri],
    };
  }

  private getIconForFileType(fileType: string): string {
    const iconMap: Record<string, string> = {
      react: 'symbol-interface',
      lwc: 'circuit-board',
      html: 'file-code',
      default: 'file',
    };
    return iconMap[fileType] || iconMap.default;
  }
}
