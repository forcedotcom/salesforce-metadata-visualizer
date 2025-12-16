/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IFileSystem, VersionInfo } from '@salesforce/metadata-core-sdk';
import * as path from 'path';
import { SfdxProjectConfigReader } from '../utils/SfdxProjectConfigReader';

/**
 * Version Info Service
 *
 * Collects API version information from project-level configuration files
 * (package.xml and sfdx-project.json). Plugins can extract file-level
 * versions themselves if needed.
 */
export class VersionInfoService {
  constructor(private fileSystem: IFileSystem) {}

  /**
   * Collect version information from project configuration files
   *
   * @param filePath - Path to the metadata file
   * @returns Version information with package and project versions (if available)
   */
  async collectVersionInfo(filePath: string): Promise<VersionInfo> {
    const versionInfo: VersionInfo = {};

    // Collect package.xml version
    const packageVersion = await this.findPackageXmlVersion(filePath);
    versionInfo.packageVersion = packageVersion || undefined;

    // Collect project sourceApiVersion
    const sourceApiVersion = await this.getSourceApiVersion(filePath);
    versionInfo.sourceApiVersion = sourceApiVersion || undefined;

    return versionInfo;
  }

  /**
   * Get sourceApiVersion from sfdx-project.json
   */
  private async getSourceApiVersion(filePath: string): Promise<string | undefined> {
    const projectRoot = await SfdxProjectConfigReader.findProjectRoot(filePath, this.fileSystem);
    if (!projectRoot) {
      return undefined;
    }
    return SfdxProjectConfigReader.readSourceApiVersion(projectRoot, this.fileSystem);
  }

  /**
   * Find package.xml version
   * Checks common locations: manifest/package.xml, project root package.xml, and parent directories
   */
  private async findPackageXmlVersion(filePath: string): Promise<string | null> {
    const projectRoot = await SfdxProjectConfigReader.findProjectRoot(filePath, this.fileSystem);
    if (!projectRoot) {
      return null;
    }

    // Check manifest/package.xml
    const manifestPath = path.join(projectRoot, 'manifest', 'package.xml');
    if (await this.fileSystem.exists(manifestPath)) {
      const version = await this.readPackageVersion(manifestPath);
      if (version) {
        return version;
      }
    }

    // Check project root package.xml
    const rootPath = path.join(projectRoot, 'package.xml');
    if (await this.fileSystem.exists(rootPath)) {
      const version = await this.readPackageVersion(rootPath);
      if (version) {
        return version;
      }
    }

    // Check parent directories (walk up from file location)
    let currentPath = path.dirname(filePath);
    const root = path.parse(currentPath).root;

    while (currentPath !== root && currentPath !== projectRoot) {
      const packageXmlPath = path.join(currentPath, 'package.xml');
      if (await this.fileSystem.exists(packageXmlPath)) {
        const version = await this.readPackageVersion(packageXmlPath);
        if (version) {
          return version;
        }
      }
      currentPath = path.dirname(currentPath);
    }

    return null;
  }

  /**
   * Read and extract version from package.xml file
   */
  private async readPackageVersion(packageXmlPath: string): Promise<string | null> {
    const result = await this.fileSystem.readFile(packageXmlPath);
    if (!result.success || !result.data) {
      return null;
    }

    const match = result.data.match(/<version>([\d.]+)<\/version>/);
    return match ? match[1] : null;
  }
}
