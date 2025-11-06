/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import * as path from 'path';
import { IFileSystem, Result, FileMetadata } from 'salesforce-metadata-visualizer-core';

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

  async listFiles(directoryPath: string, pattern?: string): Promise<Result<string[]>> {
    try {
      const uri = vscode.Uri.file(directoryPath);
      const entries = await vscode.workspace.fs.readDirectory(uri);

      let files = entries
        .filter(([_, type]) => type === vscode.FileType.File)
        .map(([name]) => path.join(directoryPath, name));

      if (pattern) {
        const regex = new RegExp(pattern);
        files = files.filter((file) => regex.test(file));
      }

      return { success: true, data: files };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error : new Error(String(error)),
      };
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
      const uris = await vscode.workspace.findFiles(pattern, '**/node_modules/**', maxResults);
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
