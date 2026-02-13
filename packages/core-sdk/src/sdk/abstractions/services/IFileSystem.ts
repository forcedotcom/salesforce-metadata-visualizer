/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { Result } from '../types/Result.js';
import { FileMetadata } from '../types/FileMetadata.js';

/**
 * Platform-agnostic file system interface
 *
 * Different platforms implement this differently:
 * - VS Code: Uses vscode.workspace APIs
 * - Node.js: Uses fs module
 * - Browser: Uses Fetch API or File API
 */
export interface IFileSystem {
  /**
   * Read file content as string
   */
  readFile(path: string): Promise<Result<string>>;

  /**
   * Write content to file
   */
  writeFile(path: string, content: string): Promise<Result<void>>;

  /**
   * Check if file exists
   */
  exists(path: string): Promise<boolean>;

  /**
   * Get file metadata
   */
  getMetadata(path: string): Promise<Result<FileMetadata>>;

  /**
   * Find files matching pattern in the current workspace
   * @param pattern Glob pattern to match files
   * @param maxResults Optional maximum number of results
   */
  findFiles(pattern: string, maxResults?: number): Promise<Result<string[]>>;

  /**
   * Get workspace root path (if applicable)
   */
  getWorkspaceRoot(): string | undefined;

  /**
   * Normalize path for current platform
   */
  normalizePath(path: string): string;
}
