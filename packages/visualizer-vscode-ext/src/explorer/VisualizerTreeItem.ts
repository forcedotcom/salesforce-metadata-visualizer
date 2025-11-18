/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import * as path from 'path';

/**
 * Tree item types
 */
export enum TreeItemType {
  FOLDER = 'folder',
  FILE = 'file',
}

/**
 * Tree item representing either a metadata type folder or a visualizable file
 */
export class VisualizerTreeItem extends vscode.TreeItem {
  constructor(
    public readonly type: TreeItemType,
    public readonly labelText: string,
    public readonly metadataType?: string,
    public readonly uri?: vscode.Uri,
    public readonly collapsibleState: vscode.TreeItemCollapsibleState = vscode
      .TreeItemCollapsibleState.None
  ) {
    super(labelText, collapsibleState);

    if (type === TreeItemType.FOLDER) {
      // Folder configuration
      this.contextValue = `visualizerFolder:${metadataType}`;
      this.iconPath = new vscode.ThemeIcon('folder', new vscode.ThemeColor('charts.blue'));
      this.tooltip = `${metadataType} files`;
    } else if (type === TreeItemType.FILE && uri) {
      // File configuration
      this.resourceUri = uri;
      this.tooltip = uri.fsPath;
      this.description = path.dirname(uri.fsPath).split(path.sep).slice(-2).join('/');

      // Set icon based on metadata type
      this.iconPath = new vscode.ThemeIcon(
        this.getIconForMetadataType(metadataType || 'unknown'),
        new vscode.ThemeColor('charts.purple')
      );

      // Set context value for menus
      this.contextValue = `visualizerFile:${metadataType}`;

      // Make it clickable - opens visualization
      this.command = {
        command: 'salesforce-metadata.openVisualizationFromExplorer',
        title: 'Open Visualization',
        arguments: [uri],
      };
    }
  }

  private getIconForMetadataType(metadataType: string): string {
    const iconMap: Record<string, string> = {
      Object: 'database',
      Flow: 'git-branch',
      Flexipage: 'layout',
      PermissionSet: 'shield',
      default: 'file',
    };
    return iconMap[metadataType] || iconMap.default;
  }
}
