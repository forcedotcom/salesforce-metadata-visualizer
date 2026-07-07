/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IFileSystem, VersionInfo } from '@salesforce/metadata-core-sdk';

/**
 * Version Info Service
 *
 * Collects API version information from project level configuration files
 * (package.xml and sfdx-project.json). Plugins can extract file level
 * versions themselves if needed.
 */
export class VersionInfoService {
  // Cache for project root lookups (filePath -> projectRoot)
  private static projectRootCache: Map<string, string | undefined> = new Map();
  // Cache for sfdx-project.json sourceApiVersion lookups (projectRoot -> version)
  private static sourceApiVersionCache: Map<string, string | undefined> = new Map();
  // Cache for package.xml version lookups (filePath -> version)
  private static packageVersionCache: Map<string, string | undefined> = new Map();

  constructor(private fileSystem: IFileSystem) {}

  /**
   * Collect version information from project configuration files
   *
   * @param filePath - Path to the metadata file
   * @returns Version information with package and project versions (if available)
   */
  async collectVersionInfo(filePath: string): Promise<VersionInfo> {
    // Find project root once and reuse for both version sources
    const projectRoot = await this.findProjectRoot(filePath);

    // Collect both versions in parallel if project root exists
    const [packageVersion, sourceApiVersion] = await Promise.all([
      this.findPackageXmlVersion(filePath, projectRoot),
      projectRoot ? this.readSourceApiVersion(projectRoot) : Promise.resolve(undefined),
    ]);

    const versionInfo: VersionInfo = {};
    if (packageVersion) {
      versionInfo.packageVersion = packageVersion;
    }
    if (sourceApiVersion) {
      versionInfo.sourceApiVersion = sourceApiVersion;
    }

    return versionInfo;
  }

  /**
   * Find SFDX project root by walking up directory tree
   * Results are cached to avoid repeated directory walks for the same file path.
   *
   * @param filePath - Path to a file within the project
   * @returns Project root path or undefined if not found
   */
  private async findProjectRoot(filePath: string): Promise<string | undefined> {
    // Check cache first
    if (VersionInfoService.projectRootCache.has(filePath)) {
      return VersionInfoService.projectRootCache.get(filePath);
    }

    let currentPath = this.fileSystem.dirname(filePath);
    const root = this.fileSystem.parse(currentPath).root;

    while (currentPath !== root) {
      const sfdxProjectPath = this.fileSystem.join(currentPath, 'sfdx-project.json');
      const exists = await this.fileSystem.exists(sfdxProjectPath);

      if (exists) {
        VersionInfoService.projectRootCache.set(filePath, currentPath);
        return currentPath;
      }

      currentPath = this.fileSystem.dirname(currentPath);
    }

    // Cache undefined to avoid re walking directories
    VersionInfoService.projectRootCache.set(filePath, undefined);
    return undefined;
  }

  /**
   * Read sourceApiVersion from sfdx-project.json
   *
   * @param projectPath - Path to project root (directory containing sfdx-project.json)
   * @returns sourceApiVersion string or undefined if not found/invalid
   */
  private async readSourceApiVersion(projectPath: string): Promise<string | undefined> {
    // Check cache first (caches undefined values to avoid re-reading files without version)
    if (VersionInfoService.sourceApiVersionCache.has(projectPath)) {
      return VersionInfoService.sourceApiVersionCache.get(projectPath);
    }

    const sfdxProjectPath = this.fileSystem.join(projectPath, 'sfdx-project.json');
    const result = await this.fileSystem.readFile(sfdxProjectPath);

    if (!result.success || !result.data) {
      // Cache undefined to avoid re reading missing files
      VersionInfoService.sourceApiVersionCache.set(projectPath, undefined);
      return undefined;
    }

    try {
      const config = JSON.parse(result.data) as { sourceApiVersion?: unknown };
      const sourceApiVersion =
        typeof config.sourceApiVersion === 'string' ? config.sourceApiVersion : undefined;
      VersionInfoService.sourceApiVersionCache.set(projectPath, sourceApiVersion);
      return sourceApiVersion;
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn(
        `[VersionInfoService] Failed to parse sfdx-project.json at ${sfdxProjectPath}:`,
        error instanceof Error ? error.message : error
      );
      // Cache undefined for invalid JSON to avoid re-parsing
      VersionInfoService.sourceApiVersionCache.set(projectPath, undefined);
      return undefined;
    }
  }

  /**
   * Find package.xml version
   * Checks common locations: manifest/package.xml, project root package.xml, and parent directories
   *
   * @param filePath - Path to the metadata file
   * @param projectRoot - Project root path (if already known, avoids re-finding)
   * @returns Package version string or undefined if not found
   */
  private async findPackageXmlVersion(
    filePath: string,
    projectRoot: string | undefined
  ): Promise<string | undefined> {
    // Check cache first
    if (VersionInfoService.packageVersionCache.has(filePath)) {
      return VersionInfoService.packageVersionCache.get(filePath);
    }

    if (!projectRoot) {
      VersionInfoService.packageVersionCache.set(filePath, undefined);
      return undefined;
    }

    // Check common locations in order of likelihood
    const commonLocations = [
      this.fileSystem.join(projectRoot, 'manifest', 'package.xml'), // Most common location
      this.fileSystem.join(projectRoot, 'package.xml'), // Project root
    ];

    // Also check parent directories from file location (may be closer to file)
    let currentPath = this.fileSystem.dirname(filePath);
    const root = this.fileSystem.parse(currentPath).root;
    while (currentPath !== root && currentPath !== projectRoot) {
      commonLocations.push(this.fileSystem.join(currentPath, 'package.xml'));
      currentPath = this.fileSystem.dirname(currentPath);
    }

    // Check common locations
    for (const packageXmlPath of commonLocations) {
      if (await this.fileSystem.exists(packageXmlPath)) {
        const version = await this.readPackageVersion(packageXmlPath);
        if (version) {
          VersionInfoService.packageVersionCache.set(filePath, version);
          return version;
        }
      }
    }

    // Cache undefined to avoid re-searching
    VersionInfoService.packageVersionCache.set(filePath, undefined);
    return undefined;
  }

  /**
   * Read and extract version from package.xml file
   *
   * @param packageXmlPath - Path to package.xml file
   * @returns Version string or undefined if not found/invalid
   */
  private async readPackageVersion(packageXmlPath: string): Promise<string | undefined> {
    const result = await this.fileSystem.readFile(packageXmlPath);
    if (!result.success || !result.data) {
      return undefined;
    }

    // Extract version using regex (more efficient than full XML parsing for this use case)
    const match = result.data.match(/<version>([\d.]+)<\/version>/);
    return match ? match[1] : undefined;
  }
}
