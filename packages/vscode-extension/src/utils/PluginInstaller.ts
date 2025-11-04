/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { exec } from 'child_process';
import { promisify } from 'util';
import { InstallationManager } from './InstallationManager';

const execAsync = promisify(exec);

export interface PluginPackageInfo {
  id: string;
  name: string;
  package: string;
  version: string;
  description: string;
  filePatterns: string[];
  author: string;
  icon?: string;
  tags?: string[];
  priority?: number;
  exportName: string;
}

export interface PluginInstallationResult {
  success: boolean;
  error?: string;
  installedPath?: string;
}

/**
 * Handles dynamic installation of plugin packages to VS Code extension storage
 */
export class PluginInstaller {
  private static instance: PluginInstaller;
  private pluginsPath: string;
  private installedPlugins: Map<string, string> = new Map();
  private installationManager: InstallationManager;

  private constructor(private extensionContext: vscode.ExtensionContext) {
    this.pluginsPath = path.join(extensionContext.globalStorageUri.fsPath, 'plugins');
    this.installationManager = InstallationManager.getInstance();
    this.ensurePluginsDirectory();
    this.loadInstalledPlugins();
    this.validateAndRepairInstallations();
    this.configureNodeModuleResolution();
  }

  /**
   * Get singleton instance
   */
  static getInstance(context: vscode.ExtensionContext): PluginInstaller {
    if (!PluginInstaller.instance) {
      PluginInstaller.instance = new PluginInstaller(context);
    }
    return PluginInstaller.instance;
  }

  /**
   * Ensure plugins directory exists and configure npm registry
   */
  private ensurePluginsDirectory(): void {
    try {
      if (!fs.existsSync(this.pluginsPath)) {
        fs.mkdirSync(this.pluginsPath, { recursive: true });
      }

      const nodeModulesPath = path.join(this.pluginsPath, 'node_modules');
      if (!fs.existsSync(nodeModulesPath)) {
        fs.mkdirSync(nodeModulesPath, { recursive: true });
      }

      // Create .npmrc to automatically route @salesforce-metadata-viz packages to verdaccio
      this.ensureNpmrc();
    } catch (error) {
      console.error('Failed to create plugins directory:', error);
    }
  }

  /**
   * Ensure .npmrc exists with correct registry configuration
   * Routes only @salesforce-metadata-viz scoped packages to local registry
   */
  private ensureNpmrc(): void {
    try {
      const npmrcPath = path.join(this.pluginsPath, '.npmrc');
      const npmrcContent = '@salesforce-metadata-viz:registry=http://localhost:4873\n';

      // Check if .npmrc exists and has correct content
      if (fs.existsSync(npmrcPath)) {
        const existingContent = fs.readFileSync(npmrcPath, 'utf8');
        if (existingContent.includes('@salesforce-metadata-viz:registry=http://localhost:4873')) {
          return; // Already configured correctly
        }
      }

      // Create or update .npmrc
      fs.writeFileSync(npmrcPath, npmrcContent, 'utf8');
      console.log(`✅ Configured registry routing for @salesforce-metadata-viz scoped packages`);
    } catch (error) {
      console.warn('Failed to create .npmrc:', error);
    }
  }

  /**
   * Configure Node.js module resolution to include plugins directory
   */
  private configureNodeModuleResolution(): void {
    try {
      const nodeModulesPath = path.join(this.pluginsPath, 'node_modules');

      // Add plugins node_modules to require resolution path
      // @ts-ignore - accessing internal Node.js module resolution
      const Module = require('module');
      const originalResolveFilename = Module._resolveFilename;

      Module._resolveFilename = function (request: string, parent: any, isMain: boolean) {
        // For scoped @salesforce-metadata-viz packages, try our plugins directory first
        if (request.startsWith('@salesforce-metadata-viz/')) {
          try {
            const pluginPath = path.join(nodeModulesPath, request);
            if (fs.existsSync(pluginPath)) {
              return path.join(pluginPath, 'dist', 'index.js');
            }
          } catch (error) {
            // Fall through to original resolution
          }
        }

        // Fall back to original resolution
        return originalResolveFilename.call(this, request, parent, isMain);
      };

      console.log(`✅ Configured Node.js module resolution for plugins directory: ${nodeModulesPath}`);
    } catch (error) {
      console.warn('Failed to configure module resolution:', error);
    }
  }

  /**
   * Load list of already installed plugins
   */
  private loadInstalledPlugins(): void {
    try {
      const manifestPath = path.join(this.pluginsPath, 'installed-plugins.json');
      if (fs.existsSync(manifestPath)) {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        this.installedPlugins = new Map(Object.entries(manifest));
      }
    } catch (error) {
      console.warn('Failed to load installed plugins manifest:', error);
    }
  }

  /**
   * Validate and repair plugin installations on startup
   */
  private validateAndRepairInstallations(): void {
    try {
      // Clean up npm temporary files first
      this.cleanupNpmTempFiles().catch(error => {
        console.warn('Failed to cleanup npm temp files:', error);
      });

      // Sync with what's actually installed
      this.syncInstalledPlugins();

      // Remove manifest entries for packages that don't exist
      const packagesToRemove: string[] = [];

      for (const [packageName] of this.installedPlugins) {
        const packagePath = path.join(this.pluginsPath, 'node_modules', packageName);
        const mainEntryPath = path.join(packagePath, 'dist', 'index.js');

        if (!fs.existsSync(packagePath) || !fs.existsSync(mainEntryPath)) {
          packagesToRemove.push(packageName);
        }
      }

      // Clean up invalid entries
      for (const packageName of packagesToRemove) {
        this.installedPlugins.delete(packageName);
      }

      if (packagesToRemove.length > 0) {
        this.saveInstalledPlugins();
        console.log(`🧹 Cleaned up ${packagesToRemove.length} invalid plugin entries`);
      }

    } catch (error) {
      console.warn('Failed to validate plugin installations:', error);
    }
  }

  /**
   * Save installed plugins manifest
   */
  private saveInstalledPlugins(): void {
    try {
      const manifestPath = path.join(this.pluginsPath, 'installed-plugins.json');
      const manifest = Object.fromEntries(this.installedPlugins);
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    } catch (error) {
      console.error('Failed to save installed plugins manifest:', error);
    }
  }

  /**
   * Check if a plugin is already installed
   */
  isPluginInstalled(packageName: string, version?: string): boolean {
    // Check if package actually exists in node_modules first
    const packagePath = path.join(this.pluginsPath, 'node_modules', packageName);
    const packageExists = fs.existsSync(packagePath);

    if (!packageExists) {
      // Clean up manifest if package doesn't exist
      if (this.installedPlugins.has(packageName)) {
        console.log(`🧹 Removing ${packageName} from manifest (package not found in node_modules)`);
        this.installedPlugins.delete(packageName);
        this.saveInstalledPlugins();
      }
      return false;
    }

    // Package exists, check version requirements
    const installedVersion = this.installedPlugins.get(packageName);

    if (!installedVersion) {
      // Package exists but not in manifest - read version from package.json
      try {
        const packageJsonPath = path.join(packagePath, 'package.json');
        if (fs.existsSync(packageJsonPath)) {
          const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
          const actualVersion = packageJson.version;

          // Update manifest with discovered version
          this.installedPlugins.set(packageName, actualVersion);
          this.saveInstalledPlugins();

          console.log(`📝 Added ${packageName}@${actualVersion} to manifest (discovered existing installation)`);

          // Check if version matches requirement
          if (version && actualVersion !== version) {
            return false;
          }

          return true;
        }
      } catch (error) {
        console.warn(`Failed to read package.json for ${packageName}:`, error);
        return false;
      }
    }

    // Check version requirement
    if (version && installedVersion !== version) {
      return false;
    }

    // Also verify that the main entry point exists
    const mainEntryPath = path.join(packagePath, 'dist', 'index.js');
    if (!fs.existsSync(mainEntryPath)) {
      console.warn(`⚠️ Plugin ${packageName} missing main entry point: ${mainEntryPath}`);
      return false;
    }

    return true;
  }


  /**
   * Clean up npm temporary files (directories starting with '.')
   */
  private async cleanupNpmTempFiles(): Promise<void> {
    const nodeModulesPath = path.join(this.pluginsPath, 'node_modules', '@salesforce-metadata-viz');

    if (!fs.existsSync(nodeModulesPath)) {
      return;
    }

    try {
      const entries = fs.readdirSync(nodeModulesPath);
      const tempFiles = entries.filter(entry => entry.startsWith('.'));

      for (const tempFile of tempFiles) {
        const tempPath = path.join(nodeModulesPath, tempFile);
        try {
          await fs.promises.rm(tempPath, { recursive: true, force: true });
          console.log(`🗑️ Removed npm temp file: ${tempFile}`);
        } catch (error) {
          console.warn(`Failed to remove temp file ${tempFile}:`, error);
        }
      }

      if (tempFiles.length > 0) {
        console.log(`✅ Cleaned up ${tempFiles.length} npm temporary files`);
      }
    } catch (error) {
      console.warn('Failed to cleanup npm temp files:', error);
    }
  }

  /**
   * Sync plugin manifest with actual installed packages
   */
  private syncInstalledPlugins(): void {
    const nodeModulesPath = path.join(this.pluginsPath, 'node_modules', '@salesforce-metadata-viz');

    if (!fs.existsSync(nodeModulesPath)) {
      return;
    }

    try {
      const installedPackages = fs.readdirSync(nodeModulesPath);

      // Only process valid package directories (not temp files starting with '.')
      const validPackages = installedPackages.filter(pkg => !pkg.startsWith('.'));

      for (const packageDir of validPackages) {
        const fullPackageName = `@salesforce-metadata-viz/${packageDir}`;
        const packagePath = path.join(nodeModulesPath, packageDir);
        const packageJsonPath = path.join(packagePath, 'package.json');

        if (fs.existsSync(packageJsonPath)) {
          try {
            const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
            const version = packageJson.version;

            // Update manifest
            this.installedPlugins.set(fullPackageName, version);
          } catch (error) {
            console.warn(`Failed to read package.json for ${fullPackageName}:`, error);
          }
        }
      }

      this.saveInstalledPlugins();
    } catch (error) {
      console.warn('Failed to sync installed plugins:', error);
    }
  }

  /**
   * Install a plugin package using npm with InstallationManager coordination
   */
  async installPlugin(pluginInfo: PluginPackageInfo): Promise<PluginInstallationResult> {
    const { package: packageName, version } = pluginInfo;
    const packageSpec = `${packageName}@${version}`;

    // Use InstallationManager to coordinate installation
    const success = await this.installationManager.registerInstallation(
      packageName,
      () => this.performInstallation(pluginInfo)
    );

    if (success) {
      return {
        success: true,
        installedPath: path.join(this.pluginsPath, 'node_modules', packageName)
      };
    } else {
      return {
        success: false,
        error: `Installation of ${packageSpec} failed after all retry attempts`
      };
    }
  }

  /**
   * Perform the actual npm installation
   */
  private async performInstallation(pluginInfo: PluginPackageInfo): Promise<boolean> {
    const { package: packageName, version } = pluginInfo;

    try {
      // Sync existing installations first
      this.syncInstalledPlugins();

      // Check if already installed
      if (this.isPluginInstalled(packageName, version)) {
        this.installationManager.markAsInstalled(packageName);
        return true;
      }

      // Create package.json if it doesn't exist
      await this.ensurePackageJson();

      // Install using npm
      const packageSpec = `${packageName}@${version}`;
      const command = `npm install ${packageSpec} --prefix "${this.pluginsPath}" --no-save --production`;

      const { stdout, stderr } = await execAsync(command, {
        cwd: this.pluginsPath,
        timeout: 60000, // 60 second timeout
      });

      // Only show warnings for non-standard stderr
      if (stderr && !stderr.includes('WARN') && !stderr.includes('deprecated')) {
        console.warn(`npm stderr: ${stderr}`);
      }

      // Verify installation
      const installedPath = path.join(this.pluginsPath, 'node_modules', packageName);
      if (!fs.existsSync(installedPath)) {
        throw new Error(`Package was not installed to expected location: ${installedPath}`);
      }

      // Update manifest
      this.installedPlugins.set(packageName, version);
      this.saveInstalledPlugins();

      return true;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      // Handle specific npm errors with cleanup
      if (errorMessage.includes('ENOTEMPTY')) {
        await this.cleanupPlugin(packageName);
        // Re-throw to let InstallationManager handle retry
        throw new Error(`Directory conflict resolved, retry needed: ${errorMessage}`);
      }

      throw error;
    }
  }

  /**
   * Install multiple plugins
   */
  async installPlugins(pluginInfos: PluginPackageInfo[]): Promise<Map<string, PluginInstallationResult>> {
    const results = new Map<string, PluginInstallationResult>();

    console.log(`📦 Installing ${pluginInfos.length} plugins...`);

    for (const pluginInfo of pluginInfos) {
      try {
        const result = await this.installPlugin(pluginInfo);
        results.set(pluginInfo.id, result);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        results.set(pluginInfo.id, { success: false, error: errorMessage });
      }
    }

    const successful = Array.from(results.values()).filter(r => r.success).length;
    console.log(`✅ Plugin installation complete: ${successful}/${pluginInfos.length} successful`);

    return results;
  }

  /**
   * Ensure package.json exists in plugins directory
   */
  private async ensurePackageJson(): Promise<void> {
    const packageJsonPath = path.join(this.pluginsPath, 'package.json');

    if (!fs.existsSync(packageJsonPath)) {
      const packageJson = {
        name: 'salesforce-metadata-visualizer-plugins',
        version: '1.0.0',
        description: 'Dynamically installed plugins for Salesforce Metadata Visualizer',
        private: true,
        dependencies: {}
      };

      fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2));
    }
  }

  /**
   * Get path to installed plugin
   */
  getPluginPath(packageName: string): string | undefined {
    if (!this.isPluginInstalled(packageName)) {
      return undefined;
    }

    return path.join(this.pluginsPath, 'node_modules', packageName);
  }

  /**
   * Get list of installed plugins
   */
  getInstalledPlugins(): Map<string, string> {
    return new Map(this.installedPlugins);
  }

  /**
   * Clean up a specific plugin (remove from disk and manifest)
   */
  private async cleanupPlugin(packageName: string): Promise<void> {
    try {
      console.log(`🧹 Cleaning up plugin: ${packageName}`);

      const packagePath = path.join(this.pluginsPath, 'node_modules', packageName);

      if (fs.existsSync(packagePath)) {
        // Remove the plugin directory
        await fs.promises.rm(packagePath, { recursive: true, force: true });
        console.log(`🗑️ Removed plugin directory: ${packagePath}`);
      }

      // Remove from manifest
      if (this.installedPlugins.has(packageName)) {
        this.installedPlugins.delete(packageName);
        this.saveInstalledPlugins();
        console.log(`📝 Removed ${packageName} from manifest`);
      }
    } catch (error) {
      console.warn(`Failed to cleanup plugin ${packageName}:`, error);
      throw error;
    }
  }

  /**
   * Uninstall a plugin
   */
  async uninstallPlugin(packageName: string): Promise<boolean> {
    try {
      console.log(`🗑️ Uninstalling plugin: ${packageName}`);

      // .npmrc in plugins directory will handle registry routing automatically
      const command = `npm uninstall ${packageName} --prefix "${this.pluginsPath}"`;
      await execAsync(command, { cwd: this.pluginsPath });

      // Update manifest
      this.installedPlugins.delete(packageName);
      this.saveInstalledPlugins();

      console.log(`✅ Successfully uninstalled ${packageName}`);
      return true;
    } catch (error) {
      console.error(`❌ Failed to uninstall plugin ${packageName}:`, error);
      return false;
    }
  }

  /**
   * Clean up all installed plugins
   */
  async cleanup(): Promise<void> {
    try {
      console.log('🧹 Cleaning up installed plugins...');

      // Remove node_modules directory
      const nodeModulesPath = path.join(this.pluginsPath, 'node_modules');
      if (fs.existsSync(nodeModulesPath)) {
        await fs.promises.rm(nodeModulesPath, { recursive: true, force: true });
      }

      // Clear manifest
      this.installedPlugins.clear();
      this.saveInstalledPlugins();

      console.log('✅ Plugin cleanup complete');
    } catch (error) {
      console.error('❌ Failed to cleanup plugins:', error);
    }
  }

  /**
   * Wait for an ongoing installation to complete
   */
  async waitForInstallation(packageName: string): Promise<boolean> {
    return await this.installationManager.waitForInstallation(packageName);
  }

  /**
   * Check if a package is currently being installed
   */
  isInstalling(packageName: string): boolean {
    return this.installationManager.isInstalling(packageName);
  }

  /**
   * Check if installation has failed
   */
  hasInstallationFailed(packageName: string): boolean {
    return this.installationManager.hasFailed(packageName);
  }

  /**
   * Get installation statistics
   */
  getStats(): { total: number; pluginsPath: string; installationStats?: any } {
    try {
      const stats = {
        total: this.installedPlugins.size,
        pluginsPath: this.pluginsPath,
        installationStats: this.installationManager.getInstallationStats()
      };

      return stats;
    } catch (error) {
      return { total: 0, pluginsPath: this.pluginsPath };
    }
  }
}