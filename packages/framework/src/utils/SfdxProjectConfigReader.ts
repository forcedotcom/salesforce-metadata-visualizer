/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IFileSystem } from '@salesforce/metadata-core-sdk';
import * as path from 'path';

/**
 * SFDX Project Configuration Reader
 *
 * Reads and caches sfdx-project.json configuration files.
 * Provides methods to find project root and read sourceApiVersion.
 *
 * This utility is part of the framework layer because it:
 * - Maintains state (cache)
 * - Is used by framework services (VersionResolutionService)
 * - Provides orchestration logic (finding root + reading config)
 */
export class SfdxProjectConfigReader {
  private static cache: Map<string, string | undefined> = new Map();

  /**
   * Read sourceApiVersion from sfdx-project.json
   *
   * @param projectPath - Path to project root (directory containing sfdx-project.json)
   * @param fileSystem - File system interface for reading files
   * @returns sourceApiVersion string or undefined if not found/invalid
   */
  static async readSourceApiVersion(
    projectPath: string,
    fileSystem: IFileSystem
  ): Promise<string | undefined> {
    // Check cache first (caches undefined values to avoid re-reading files without version)
    if (this.cache.has(projectPath)) {
      return this.cache.get(projectPath);
    }

    const sfdxProjectPath = path.join(projectPath, 'sfdx-project.json');
    const result = await fileSystem.readFile(sfdxProjectPath);

    if (!result.success || !result.data) {
      // Cache undefined to avoid re-reading missing files
      this.cache.set(projectPath, undefined);
      return undefined;
    }

    try {
      const config = JSON.parse(result.data);
      const sourceApiVersion = config.sourceApiVersion as string | undefined;
      this.cache.set(projectPath, sourceApiVersion);
      return sourceApiVersion;
    } catch {
      // Cache undefined for invalid JSON to avoid re-parsing
      this.cache.set(projectPath, undefined);
      return undefined;
    }
  }

  /**
   * Find SFDX project root by walking up directory tree
   *
   * @param filePath - Path to a file within the project
   * @param fileSystem - File system interface for checking file existence
   * @returns Project root path or undefined if not found
   */
  static async findProjectRoot(
    filePath: string,
    fileSystem: IFileSystem
  ): Promise<string | undefined> {
    let currentPath = path.dirname(filePath);
    const root = path.parse(currentPath).root;

    while (currentPath !== root) {
      const sfdxProjectPath = path.join(currentPath, 'sfdx-project.json');

      const exists = await fileSystem.exists(sfdxProjectPath);

      if (exists) {
        return currentPath;
      }

      currentPath = path.dirname(currentPath);
    }

    return undefined;
  }
}
