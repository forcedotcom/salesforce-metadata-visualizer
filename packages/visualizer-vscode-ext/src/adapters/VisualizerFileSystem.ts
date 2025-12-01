/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import * as path from 'path';
import { IFileSystem, Result, FileMetadata } from '@salesforce/metadata-core-sdk';

/**
 * VS Code implementation of IFileSystem
 */
export class VisualizerFileSystem implements IFileSystem {
  async readFile(filePath: string): Promise<Result<string>> {
    try {
      const uri = vscode.Uri.file(filePath);
      const content = await vscode.workspace.fs.readFile(uri);
      return {
        success: true,
        data: Buffer.from(content).toString('utf-8'),
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error : new Error(String(error)),
      };
    }
  }

  async writeFile(filePath: string, content: string): Promise<Result<void>> {
    try {
      const uri = vscode.Uri.file(filePath);
      const buffer = Buffer.from(content, 'utf-8');
      await vscode.workspace.fs.writeFile(uri, buffer);
      return { success: true, data: undefined };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error : new Error(String(error)),
      };
    }
  }

  async exists(filePath: string): Promise<boolean> {
    try {
      const uri = vscode.Uri.file(filePath);
      await vscode.workspace.fs.stat(uri);
      return true;
    } catch {
      return false;
    }
  }

  async getMetadata(filePath: string): Promise<Result<FileMetadata>> {
    try {
      const uri = vscode.Uri.file(filePath);
      const stat = await vscode.workspace.fs.stat(uri);

      return {
        success: true,
        data: {
          path: filePath,
          fileName: path.basename(filePath),
          extension: path.extname(filePath),
          size: stat.size,
          lastModified: new Date(stat.mtime),
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error : new Error(String(error)),
      };
    }
  }

  async findFiles(pattern: string, maxResults?: number): Promise<Result<string[]>> {
    try {
      // Exclude common directories that shouldn't be searched
      const excludePattern = '**/node_modules/**';

      // Search in the current workspace folder (first workspace folder)
      const workspaceFolder = vscode.workspace.workspaceFolders?.[0];

      if (!workspaceFolder) {
        // No workspace folder available, return empty result
        return { success: true, data: [] };
      }

      // Use RelativePattern to scope search to the current workspace folder
      const uris = await vscode.workspace.findFiles(
        new vscode.RelativePattern(workspaceFolder, pattern),
        excludePattern,
        maxResults
      );

      const paths = uris.map((uri) => uri.fsPath);
      return { success: true, data: paths };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error : new Error(String(error)),
      };
    }
  }

  getWorkspaceRoot(): string | undefined {
    return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  }

  normalizePath(filePath: string): string {
    return path.normalize(filePath);
  }
}
