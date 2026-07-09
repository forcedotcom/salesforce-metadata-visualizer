/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import * as path from 'path';
import { IFileSystem, Result, FileMetadata, ParsedPath } from '@salesforce/metadata-core-sdk';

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

  async readDirectory(dirPath: string): Promise<Result<Array<{ name: string; isFile: boolean }>>> {
    try {
      const uri = vscode.Uri.file(dirPath);
      const entries = await vscode.workspace.fs.readDirectory(uri);
      const data = entries.map(([name, type]) => ({
        name,
        isFile: type === vscode.FileType.File,
      }));
      return { success: true, data };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error : new Error(String(error)),
      };
    }
  }

  async getMetadata(filePath: string): Promise<Result<FileMetadata>> {
    try {
      return {
        success: true,
        data: {
          path: filePath,
          fileName: path.basename(filePath),
          extension: path.extname(filePath),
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

  get separator(): string {
    return path.sep;
  }

  basename(filePath: string, ext?: string): string {
    return path.basename(filePath, ext);
  }

  dirname(filePath: string): string {
    return path.dirname(filePath);
  }

  join(...segments: string[]): string {
    // Use VS Code Uri API for better integration
    if (segments.length === 0) {
      return '.';
    }

    // Handle absolute paths properly
    const firstSegment = segments[0];
    if (this.isAbsolute(firstSegment)) {
      const baseUri = vscode.Uri.file(firstSegment);
      const remainingSegments = segments.slice(1).filter((s) => s.length > 0);
      if (remainingSegments.length === 0) {
        return baseUri.fsPath;
      }
      const resultUri = vscode.Uri.joinPath(baseUri, ...remainingSegments);
      return resultUri.fsPath;
    }

    // For relative paths, use path.join as fallback
    return path.join(...segments);
  }

  extname(filePath: string): string {
    return path.extname(filePath);
  }

  parse(filePath: string): ParsedPath {
    return path.parse(filePath);
  }

  relative(from: string, to: string): string {
    return path.relative(from, to);
  }

  resolve(...segments: string[]): string {
    // Use path.resolve for consistency and proper handling of all edge cases
    return path.resolve(...segments);
  }

  isAbsolute(filePath: string): boolean {
    return path.isAbsolute(filePath);
  }
}
