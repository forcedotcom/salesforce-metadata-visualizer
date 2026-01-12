/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as fs from 'fs';
import * as path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';
import type { E2ETestConfig } from './types/E2ETestConfig.js';
import type { VSIXPackageResult } from './types/VSIXPackageResult.js';

const execAsync = promisify(exec);

/**
 * Handles packaging the VS Code extension with plugins into a VSIX file
 */
export class VSIXPackager {
  private config: E2ETestConfig;
  private logs: string[] = [];

  constructor(config: E2ETestConfig) {
    this.config = config;
  }

  /**
   * Packages the extension with current plugins into a VSIX file
   */
  async packageVSIX(frameworkPath: string): Promise<VSIXPackageResult> {
    const startTime = Date.now();
    this.log('Starting VSIX packaging process...');

    try {
      const vsixOutputPath = this.getVSIXOutputPath();
      const extensionPath = path.join(frameworkPath, 'packages', 'visualizer-vscode-ext');

      // Ensure plugins are built and linked
      await this.ensurePluginsLinked(frameworkPath);

      // Update extension package.json if needed
      await this.updateExtensionDependencies(extensionPath);

      // Build the extension
      await this.buildExtension(extensionPath);

      // Package as VSIX
      const vsixPath = await this.createVSIX(extensionPath, vsixOutputPath);

      // Get package info
      const packageInfo = await this.getPackageInfo(extensionPath, vsixPath);

      this.log('VSIX packaging completed successfully');
      return this.createSuccessResult(vsixPath, startTime, packageInfo);
    } catch (error) {
      this.log(`VSIX packaging failed: ${error}`);
      return this.createFailureResult(startTime, error as Error);
    }
  }

  /**
   * Gets the VSIX output path
   */
  private getVSIXOutputPath(): string {
    return path.resolve(this.config.pluginRepoPath, this.config.vsixOutputPath || './tmp');
  }

  /**
   * Ensures plugins are properly linked and built
   */
  private async ensurePluginsLinked(frameworkPath: string): Promise<void> {
    this.log('Ensuring plugins are linked and built...');

    const pluginsPath = this.config.pluginRepoPath;

    // Make sure plugins are built
    await execAsync('npm run build', { cwd: pluginsPath });

    // Verify the framework can see the plugins
    const frameworkPackageJson = path.join(frameworkPath, 'packages', 'framework', 'package.json');
    const packageJson = JSON.parse(fs.readFileSync(frameworkPackageJson, 'utf8'));

    if (packageJson.dependencies['@salesforce/metadata-plugins']) {
      this.log('Plugins dependency found in framework');
    } else {
      throw new Error('Plugins not properly linked to framework');
    }

    this.log('Plugins verification completed');
  }

  /**
   * Updates extension dependencies if needed
   */
  private async updateExtensionDependencies(extensionPath: string): Promise<void> {
    this.log('Checking extension dependencies...');

    const packageJsonPath = path.join(extensionPath, 'package.json');
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));

    // Verify extension has required dependencies
    const requiredDeps = ['@salesforce/metadata-visualizer-core', '@salesforce/metadata-core-sdk'];

    let needsUpdate = false;
    for (const dep of requiredDeps) {
      if (!packageJson.dependencies[dep]) {
        this.log(`Missing dependency: ${dep}`);
        needsUpdate = true;
      }
    }

    if (needsUpdate) {
      this.log('Installing missing dependencies...');
      await execAsync('npm install', { cwd: extensionPath });
    }

    this.log('Extension dependencies verified');
  }

  /**
   * Builds the extension
   */
  private async buildExtension(extensionPath: string): Promise<void> {
    this.log('Building VS Code extension...');

    // Clean previous build
    await execAsync('npm run clean', { cwd: extensionPath });

    // Build extension
    await execAsync('npm run package', { cwd: extensionPath });

    this.log('Extension built successfully');
  }

  /**
   * Creates the VSIX package
   */
  private async createVSIX(extensionPath: string, outputPath: string): Promise<string> {
    this.log('Creating VSIX package...');

    // Ensure output directory exists
    fs.mkdirSync(outputPath, { recursive: true });

    // Get extension package info for naming
    const packageJsonPath = path.join(extensionPath, 'package.json');
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));

    const vsixName = `${packageJson.name}-${packageJson.version}.vsix`;
    const vsixPath = path.join(outputPath, vsixName);

    // Remove existing VSIX if it exists
    if (fs.existsSync(vsixPath)) {
      fs.unlinkSync(vsixPath);
    }

    // Package extension
    const packageCmd = `npx vsce package --no-dependencies --out "${vsixPath}"`;
    await execAsync(packageCmd, { cwd: extensionPath });

    if (!fs.existsSync(vsixPath)) {
      throw new Error(`VSIX file was not created at ${vsixPath}`);
    }

    this.log(`VSIX created at: ${vsixPath}`);
    return vsixPath;
  }

  /**
   * Gets package information
   */
  private async getPackageInfo(
    extensionPath: string,
    vsixPath: string
  ): Promise<{
    version: string;
    fileSize: number;
    includedPlugins: string[];
  }> {
    // Get version from package.json
    const packageJsonPath = path.join(extensionPath, 'package.json');
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));

    // Get file size
    const stats = fs.statSync(vsixPath);

    // Get included plugins by reading from the built extension
    const includedPlugins = await this.getIncludedPlugins();

    return {
      version: packageJson.version,
      fileSize: stats.size,
      includedPlugins,
    };
  }

  /**
   * Gets list of plugins included in the package
   */
  private async getIncludedPlugins(): Promise<string[]> {
    try {
      const pluginsIndexPath = path.join(this.config.pluginRepoPath, 'src', 'index.ts');
      const indexContent = fs.readFileSync(pluginsIndexPath, 'utf8');

      // Extract plugin names from the index file
      const pluginMatches = indexContent.match(/export \{ (\w+Visualizer) \}/g);
      if (pluginMatches) {
        return pluginMatches.map((match) => {
          const pluginName = match.match(/(\w+Visualizer)/)?.[1];
          return pluginName?.replace('Visualizer', '') || 'unknown';
        });
      }

      return [];
    } catch (error) {
      this.log(`Could not determine included plugins: ${error}`);
      return ['unknown'];
    }
  }

  /**
   * Creates success result
   */
  private createSuccessResult(
    vsixPath: string,
    startTime: number,
    packageInfo: {
      version: string;
      fileSize: number;
      includedPlugins: string[];
    }
  ): VSIXPackageResult {
    return {
      success: true,
      vsixPath,
      fileSize: packageInfo.fileSize,
      duration: Date.now() - startTime,
      version: packageInfo.version,
      includedPlugins: packageInfo.includedPlugins,
      logs: [...this.logs],
    };
  }

  /**
   * Creates failure result
   */
  private createFailureResult(startTime: number, error: Error): VSIXPackageResult {
    return {
      success: false,
      vsixPath: '',
      fileSize: 0,
      duration: Date.now() - startTime,
      version: 'unknown',
      includedPlugins: [],
      error: error.message,
      logs: [...this.logs],
    };
  }

  /**
   * Logs a message
   */
  private log(message: string): void {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] VSIXPackager: ${message}`;
    this.logs.push(logMessage);
    console.log(logMessage);
  }
}
