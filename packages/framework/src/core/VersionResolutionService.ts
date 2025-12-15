/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IFileSystem } from '@salesforce/metadata-core-sdk';
import * as path from 'path';
import { SfdxProjectConfigReader } from '../utils/SfdxProjectConfigReader';

/**
 * Version resolution result
 */
export interface VersionResolutionResult {
  /**
   * Resolved API version (e.g., "58.0")
   */
  apiVersion: string;

  /**
   * Source of the version (file, package, or project)
   */
  source: 'file' | 'package' | 'project';
}

/**
 * Version Resolution Service
 *
 * Resolves API version using priority-based strategy:
 * Priority 1: File-level <apiVersion> tag
 * Priority 2: package.xml <version> tag
 * Priority 3: sfdx-project.json sourceApiVersion
 *
 * Throws error if version cannot be determined (no fallback).
 */
export class VersionResolutionService {
  constructor(private fileSystem: IFileSystem) {}

  /**
   * Resolve API version using priority-based strategy
   *
   * @param filePath - Path to the metadata file
   * @returns Resolved version information
   * @throws Error if version cannot be determined
   */
  async resolveVersion(filePath: string): Promise<VersionResolutionResult> {
    // Priority 1: Metadata file-level apiVersion tag
    const fileContentResult = await this.fileSystem.readFile(filePath);
    if (fileContentResult.success && fileContentResult.data) {
      const apiVersionTag = this.extractFileVersion(fileContentResult.data);
      if (apiVersionTag) {
        return {
          apiVersion: apiVersionTag,
          source: 'file',
        };
      }
    }

    // Priority 2: package.xml version
    const packageVersion = await this.findPackageXmlVersion(filePath);
    if (packageVersion) {
      return {
        apiVersion: packageVersion,
        source: 'package',
      };
    }

    // Priority 3: project sourceApiVersion (read from sfdx-project.json)
    const sourceApiVersion = await this.getSourceApiVersion(filePath);
    if (sourceApiVersion) {
      return {
        apiVersion: sourceApiVersion,
        source: 'project',
      };
    }

    // If all sources fail, throw error (no fallback)
    throw new Error(
      `Cannot determine API version for ${filePath}. ` +
        `No apiVersion tag found in file, no package.xml version, and no sourceApiVersion in sfdx-project.json. ` +
        `Please add an apiVersion tag to the file or set sourceApiVersion in sfdx-project.json.`
    );
  }

  /**
   * Extract API version from XML content
   */
  private extractFileVersion(content: string): string | null {
    const match = content.match(/<apiVersion>([\d.]+)<\/apiVersion>/);
    return match ? match[1] : null;
  }

  /**
   * Get sourceApiVersion from sfdx-project.json (cached)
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
    // Find project root to locate package.xml files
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
