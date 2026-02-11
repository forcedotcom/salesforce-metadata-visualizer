/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as fs from 'fs';
import * as path from 'path';

/**
 * Helper utilities for implementing getVizDependentFilePaths
 *
 * Provides common patterns for finding visualization-dependent files:
 * - Finding files in sibling directories (e.g., object/fields/*.field-meta.xml)
 * - Finding parent files (e.g., object file from field file)
 * - General file pattern matching
 *
 * @example Basic usage - find files in sibling directory:
 * ```typescript
 * getVizDependentFilePaths(filePath: string): string[] {
 *   return VizDependentPathsHelper.findFilesInSiblingDirectory(
 *     filePath,
 *     'fields',
 *     '*.field-meta.xml'
 *   );
 * }
 * ```
 *
 * @example Advanced usage - handle child-to-parent relationship:
 * ```typescript
 * getVizDependentFilePaths(filePath: string): string[] {
 *   // If this is a child file, find parent and get its dependencies
 *   if (filePath.endsWith('.field-meta.xml')) {
 *     const parentFile = VizDependentPathsHelper.findParentFile(
 *       filePath,
 *       '*.object-meta.xml'
 *     );
 *     if (parentFile) {
 *       return this.getVizDependentFilePaths(parentFile);
 *     }
 *   }
 *
 *   // If this is a parent file, find all child files
 *   return VizDependentPathsHelper.findFilesInSiblingDirectory(
 *     filePath,
 *     'fields',
 *     '*.field-meta.xml'
 *   );
 * }
 * ```
 */
export class VizDependentPathsHelper {
  /**
   * Find files matching a pattern in a sibling directory
   *
   * Common use case: When visualizing a parent file, find all related files
   * in a sibling directory (e.g., object file -> fields/*.field-meta.xml)
   * Always includes the main file in the result.
   *
   * @param filePath - Path to the main file
   * @param siblingDirName - Name of the sibling directory (e.g., 'fields', 'classes')
   * @param siblingFilePattern - File pattern to match files in the sibling directory (e.g., '*.field-meta.xml')
   * @returns Array of absolute file paths (always includes the main file)
   *
   * @example
   * ```typescript
   * // Find all field files for an object
   * const paths = VizDependentPathsHelper.findFilesInSiblingDirectory(
   *   '/workspace/objects/MyObject__c/MyObject__c.object-meta.xml',
   *   'fields',
   *   '*.field-meta.xml'
   * );
   * // Returns: [
   * //   '/workspace/objects/MyObject__c/fields/Field1__c.field-meta.xml',
   * //   '/workspace/objects/MyObject__c/fields/Field2__c.field-meta.xml',
   * //   '/workspace/objects/MyObject__c/MyObject__c.object-meta.xml'
   * // ]
   * ```
   */
  static findFilesInSiblingDirectory(
    filePath: string,
    siblingDirName: string,
    siblingFilePattern: string
  ): string[] {
    const mainDir = path.dirname(filePath);
    const siblingDir = path.join(mainDir, siblingDirName);

    if (!fs.existsSync(siblingDir)) {
      return [filePath];
    }

    const files = fs
      .readdirSync(siblingDir)
      .filter((file) => this.matchesPattern(file, siblingFilePattern))
      .map((file) => path.join(siblingDir, file));

    return [...files, filePath];
  }

  /**
   * Find parent file matching a pattern by searching up the directory hierarchy
   *
   * Common use case: When a child file changes, find the parent file that should
   * be re-visualized (e.g., field file -> object file). Searches up the directory
   * tree until it finds a matching file, reaches the root, or exceeds 5 levels.
   *
   * @param filePath - Path to the child file
   * @param parentPattern - Pattern to match parent file (e.g., '*.object-meta.xml')
   * @returns Absolute path to parent file, or null if not found
   *
   * @example
   * ```typescript
   * // Find parent object file from a field file
   * const parentFile = VizDependentPathsHelper.findParentFile(
   *   '/workspace/objects/MyObject__c/fields/Field1__c.field-meta.xml',
   *   '*.object-meta.xml'
   * );
   * // Returns: '/workspace/objects/MyObject__c/MyObject__c.object-meta.xml'
   * ```
   */
  static findParentFile(filePath: string, parentPattern: string): string | null {
    let currentDir = path.dirname(filePath);
    const rootPath = path.parse(filePath).root;
    let levelsSearched = 0;
    const maxLevels = 5;

    // Search up the directory tree until we find a match or reach root
    while (true) {
      // Check if we've exceeded max levels
      if (levelsSearched >= maxLevels) {
        break;
      }

      // Check if we've reached the root directory
      if (currentDir === rootPath || currentDir === path.dirname(currentDir)) {
        break;
      }

      if (!fs.existsSync(currentDir)) {
        break;
      }

      // Look for files matching the pattern in the current directory
      try {
        const files = fs.readdirSync(currentDir).filter((file) => {
          const filePath = path.join(currentDir, file);
          return fs.statSync(filePath).isFile() && this.matchesPattern(file, parentPattern);
        });

        if (files.length > 0) {
          // If multiple files match, return the first one
          // In practice, there should typically be only one parent file
          return path.join(currentDir, files[0]);
        }
      } catch {
        // If we can't read the directory, continue searching up
        // This handles permission errors gracefully
      }

      // Move up one level
      const parentDir = path.dirname(currentDir);
      if (parentDir === currentDir) {
        // Reached root (shouldn't happen due to check above, but safety check)
        break;
      }
      currentDir = parentDir;
      levelsSearched++;
    }

    return null;
  }

  /**
   * Check if a filename matches a pattern
   *
   * Supports simple wildcard patterns:
   * - `*.ext` matches files ending with `.ext`
   * - `prefix.*` matches files starting with `prefix.`
   * - `exact` matches exact filename
   *
   * @param filename - Filename to check
   * @param pattern - Pattern to match against
   * @returns True if filename matches pattern
   *
   * @private
   */
  private static matchesPattern(filename: string, pattern: string): boolean {
    // Handle wildcard patterns
    if (pattern.startsWith('*')) {
      return filename.endsWith(pattern.slice(1));
    }
    if (pattern.endsWith('*')) {
      return filename.startsWith(pattern.slice(0, -1));
    }

    // Handle exact match or suffix match
    return filename === pattern || filename.endsWith(pattern);
  }
}
