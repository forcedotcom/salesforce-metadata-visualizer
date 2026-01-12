/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { exec } from 'child_process';
import { promisify } from 'util';
import type { E2ETestConfig } from './types/E2ETestConfig.js';
import type { FrameworkBuildResult } from './types/FrameworkBuildResult.js';

const execAsync = promisify(exec);

/**
 * Handles downloading and building the framework for E2E testing
 */
export class FrameworkBuilder {
  private config: E2ETestConfig;
  private logs: string[] = [];

  constructor(config: E2ETestConfig) {
    this.config = config;
  }

  /**
   * Downloads and builds the framework
   */
  async buildFramework(): Promise<FrameworkBuildResult> {
    const startTime = Date.now();
    this.log('Starting framework build process...');

    try {
      const frameworkPath = this.getFrameworkPath();

      // Check for cached build
      if (this.config.useCachedBuild && (await this.isCachedBuildValid(frameworkPath))) {
        this.log('Using cached framework build');
        return this.createSuccessResult(frameworkPath, startTime, true);
      }

      // Clean existing framework directory
      await this.cleanFrameworkDirectory(frameworkPath);

      // Clone framework repository
      await this.cloneFramework(frameworkPath);

      // Install dependencies and build
      await this.installAndBuild(frameworkPath);

      // Get version and commit info
      const { version, commitHash } = await this.getFrameworkInfo(frameworkPath);

      // Cache build metadata
      await this.cacheBuildMetadata(frameworkPath, version, commitHash);

      this.log('Framework build completed successfully');
      return this.createSuccessResult(frameworkPath, startTime, false, version, commitHash);
    } catch (error) {
      this.log(`Framework build failed: ${error}`);
      return this.createFailureResult(startTime, error as Error);
    }
  }

  /**
   * Gets the framework build path
   */
  private getFrameworkPath(): string {
    return path.resolve(
      this.config.pluginRepoPath,
      this.config.frameworkBuildPath || './tmp/framework'
    );
  }

  /**
   * Checks if cached build is valid
   */
  private async isCachedBuildValid(frameworkPath: string): Promise<boolean> {
    try {
      const cacheMetadataPath = path.join(frameworkPath, '.e2e-build-cache.json');
      if (!fs.existsSync(cacheMetadataPath)) {
        return false;
      }

      const metadata = JSON.parse(fs.readFileSync(cacheMetadataPath, 'utf8'));
      const currentTime = Date.now();
      const cacheAge = currentTime - metadata.buildTime;

      // Cache is valid for 24 hours
      const CACHE_DURATION = 24 * 60 * 60 * 1000;

      if (cacheAge > CACHE_DURATION) {
        this.log('Cached build is too old, rebuilding');
        return false;
      }

      // Check if framework packages exist
      const packagesPath = path.join(frameworkPath, 'packages');
      const requiredPackages = ['core-sdk', 'framework', 'visualizer-vscode-ext'];

      for (const pkg of requiredPackages) {
        const pkgPath = path.join(packagesPath, pkg, 'dist');
        if (!fs.existsSync(pkgPath)) {
          this.log(`Package ${pkg} dist folder missing, rebuilding`);
          return false;
        }
      }

      this.log('Cached build is valid');
      return true;
    } catch (error) {
      this.log(`Cache validation failed: ${error}`);
      return false;
    }
  }

  /**
   * Cleans the framework directory
   */
  private async cleanFrameworkDirectory(frameworkPath: string): Promise<void> {
    this.log('Cleaning framework directory...');
    if (fs.existsSync(frameworkPath)) {
      await execAsync(`rm -rf "${frameworkPath}"`);
    }
    fs.mkdirSync(frameworkPath, { recursive: true });
  }

  /**
   * Clones the framework repository
   */
  private async cloneFramework(frameworkPath: string): Promise<void> {
    this.log('Acquiring framework repository...');

    const repoUrl =
      this.config.frameworkRepoUrl ||
      'https://git.soma.salesforce.com/es-platform-ai/salesforce-metadata-visualizer.git';
    const ref = this.config.frameworkRef || 'main';

    const parentDir = path.dirname(frameworkPath);
    const dirName = path.basename(frameworkPath);

    // Always use git clone, even for local paths to avoid file copy issues
    if (this.isLocalPath(repoUrl)) {
      this.log(`Cloning local git repository: ${repoUrl}`);
      // Convert local path to file:// URL for git clone
      const localRepoUrl = `file://${path.resolve(repoUrl)}`;
      await this.cloneRemoteRepository(localRepoUrl, ref, parentDir, dirName);
    } else {
      this.log(`Cloning remote framework repository: ${repoUrl}:${ref}`);
      await this.cloneRemoteRepository(repoUrl, ref, parentDir, dirName);
    }
  }

  /**
   * Checks if a path is local
   */
  private isLocalPath(path: string): boolean {
    return (
      path.startsWith('/') ||
      path.startsWith('./') ||
      path.startsWith('../') ||
      path.startsWith('~')
    );
  }

  /**
   * Clones a remote repository
   */
  private async cloneRemoteRepository(
    repoUrl: string,
    ref: string,
    parentDir: string,
    dirName: string
  ): Promise<void> {
    try {
      // Try to clone with specific branch first
      const cloneCmd = `git clone --depth 1 --branch ${ref} "${repoUrl}" "${dirName}"`;
      await execAsync(cloneCmd, { cwd: parentDir });
      this.log(`Cloned framework from ${repoUrl}:${ref}`);
    } catch (error) {
      // Fallback: clone default branch then checkout
      this.log(`Branch ${ref} not found, trying default branch...`);
      const cloneDefaultCmd = `git clone --depth 1 "${repoUrl}" "${dirName}"`;
      await execAsync(cloneDefaultCmd, { cwd: parentDir });

      try {
        const frameworkPath = path.join(parentDir, dirName);
        await execAsync(`git fetch origin ${ref} && git checkout ${ref}`, { cwd: frameworkPath });
        this.log(`Switched to branch: ${ref}`);
      } catch (checkoutError) {
        this.log(`Warning: Could not checkout ${ref}, using default branch`);
      }
    }
  }

  /**
   * Installs dependencies and builds the framework
   */
  private async installAndBuild(frameworkPath: string): Promise<void> {
    this.log('Installing framework dependencies...');

    // Install dependencies
    await execAsync('npm ci', { cwd: frameworkPath });
    this.log('Dependencies installed');

    // Link plugins repository BEFORE building
    await this.linkPluginsRepository(frameworkPath);

    // Build all packages
    this.log('Building framework packages...');
    await execAsync('npm run build', { cwd: frameworkPath });
    this.log('Framework packages built');
  }

  /**
   * Links the current plugins repository to the framework
   */
  private async linkPluginsRepository(frameworkPath: string): Promise<void> {
    this.log('Linking plugins repository...');

    // Create symlink to current plugins repo (live reference, not copy)
    const tmpDir = path.dirname(frameworkPath);
    const pluginsLinkPath = path.join(tmpDir, 'salesforce-metadata-plugins');
    const currentPluginsPath = this.config.pluginRepoPath;

    // Remove existing link/directory if it exists
    if (fs.existsSync(pluginsLinkPath)) {
      await execAsync(`rm -rf "${pluginsLinkPath}"`);
    }

    // Create symlink to live plugins repository
    await execAsync(`ln -sf "${path.resolve(currentPluginsPath)}" "${pluginsLinkPath}"`);

    // Ensure plugins are built in the actual repository (not a copy)
    // This ensures we're always using the latest plugin code
    this.log('Building plugins in source repository...');
    await execAsync('npm run build', { cwd: currentPluginsPath });

    this.log('Plugins repository linked to live source');
  }

  /**
   * Gets framework version and commit hash
   */
  private async getFrameworkInfo(
    frameworkPath: string
  ): Promise<{ version: string; commitHash: string }> {
    try {
      const packageJsonPath = path.join(frameworkPath, 'package.json');
      const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));

      const { stdout: commitHash } = await execAsync('git rev-parse HEAD', { cwd: frameworkPath });

      return {
        version: packageJson.version,
        commitHash: commitHash.trim(),
      };
    } catch (error) {
      return {
        version: 'unknown',
        commitHash: 'unknown',
      };
    }
  }

  /**
   * Caches build metadata
   */
  private async cacheBuildMetadata(
    frameworkPath: string,
    version: string,
    commitHash: string
  ): Promise<void> {
    const metadata = {
      buildTime: Date.now(),
      version,
      commitHash,
      config: {
        frameworkRepoUrl: this.config.frameworkRepoUrl,
        frameworkRef: this.config.frameworkRef,
      },
    };

    const cacheFilePath = path.join(frameworkPath, '.e2e-build-cache.json');
    fs.writeFileSync(cacheFilePath, JSON.stringify(metadata, null, 2));
  }

  /**
   * Creates success result
   */
  private createSuccessResult(
    frameworkPath: string,
    startTime: number,
    usedCache: boolean,
    version: string = 'unknown',
    commitHash: string = 'unknown'
  ): FrameworkBuildResult {
    return {
      success: true,
      frameworkPath,
      usedCache,
      buildDuration: Date.now() - startTime,
      frameworkVersion: version,
      commitHash,
      logs: [...this.logs],
    };
  }

  /**
   * Creates failure result
   */
  private createFailureResult(startTime: number, error: Error): FrameworkBuildResult {
    return {
      success: false,
      frameworkPath: '',
      usedCache: false,
      buildDuration: Date.now() - startTime,
      frameworkVersion: 'unknown',
      commitHash: 'unknown',
      error: error.message,
      logs: [...this.logs],
    };
  }

  /**
   * Logs a message
   */
  private log(message: string): void {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] FrameworkBuilder: ${message}`;
    this.logs.push(logMessage);
    console.log(logMessage);
  }
}
