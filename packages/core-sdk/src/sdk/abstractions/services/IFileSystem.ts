/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { Result } from '../types/Result.js';
import { FileMetadata } from '../types/FileMetadata.js';

/**
 * Parsed path object returned by parse()
 */
export interface ParsedPath {
  root: string;
  dir: string;
  base: string;
  ext: string;
  name: string;
}

/**
 * Platform-agnostic file system interface
 *
 * Different platforms implement this differently:
 * - VS Code: Uses vscode.workspace APIs
 * - Node.js: Uses fs module
 * - Browser: Uses Fetch API or File API
 */
export interface IFileSystem {
  dummyAdditionalMethod(): void; // This is a dummy method to illustrate adding new methods in the future without breaking existing implementations.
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
   * List directory contents with entry type.
   * @param dirPath Absolute path to the directory
   * @returns Result with array of { name, isFile } for each entry, or error if directory cannot be read
   */
  readDirectory(dirPath: string): Promise<Result<Array<{ name: string; isFile: boolean }>>>;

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

  /**
   * Path separator for the current platform ('/' or '\')
   */
  readonly separator: string;

  /**
   * Get the last portion of a path (similar to path.basename)
   * @param filePath The file path
   * @param ext Optional extension to remove from the result
   */
  basename(filePath: string, ext?: string): string;

  /**
   * Get the directory name of a path (similar to path.dirname)
   * @param filePath The file path
   */
  dirname(filePath: string): string;

  /**
   * Join path segments together (similar to path.join)
   * @param segments Path segments to join
   */
  join(...segments: string[]): string;

  /**
   * Get the extension of a path (similar to path.extname)
   * @param filePath The file path
   */
  extname(filePath: string): string;

  /**
   * Parse a path into its components (similar to path.parse)
   * @param filePath The file path
   */
  parse(filePath: string): ParsedPath;

  /**
   * Get the relative path from one path to another (similar to path.relative)
   * @param from The source path
   * @param to The target path
   */
  relative(from: string, to: string): string;

  /**
   * Resolve path segments into an absolute path (similar to path.resolve)
   * @param segments Path segments to resolve
   */
  resolve(...segments: string[]): string;

  /**
   * Check if a path is absolute (similar to path.isAbsolute)
   * @param filePath The file path
   */
  isAbsolute(filePath: string): boolean;
}
