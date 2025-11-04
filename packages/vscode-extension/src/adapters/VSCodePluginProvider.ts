/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import {
  IPluginProvider,
  IMetadataVisualizer,
  PluginMetadataInfo,
} from '@salesforce-metadata-viz/core';
import { PluginInstaller, PluginPackageInfo } from '../utils/PluginInstaller';
import { InstallationManager } from '../utils/InstallationManager';
import pluginRegistryData from '../config/PluginRegistry.json';

/**
 * VS Code plugin provider with dynamic plugin installation
 *
 * New approach:
 * - Loads plugin metadata from static registry
 * - Installs plugins as npm packages to extension storage
 * - Lazy loads plugins from node_modules using require()
 * - Keeps extension size minimal while supporting unlimited plugin growth
 */
export class VSCodePluginProvider implements IPluginProvider {
  private pluginCache = new Map<string, IMetadataVisualizer<any>>();
  private discoveryCache: PluginMetadataInfo[] | null = null;
  private pluginInstaller: PluginInstaller;
  private pluginRegistry: PluginPackageInfo[];
  private installationManager: InstallationManager;

  constructor(private context: vscode.ExtensionContext) {
    this.pluginInstaller = PluginInstaller.getInstance(context);
    this.pluginRegistry = pluginRegistryData.plugins as PluginPackageInfo[];
    this.installationManager = InstallationManager.getInstance();
  }

  /**
   * Dynamic require helper that avoids webpack static analysis
   */
  private dynamicRequire(packageName: string): any {
    // Use eval to prevent webpack from analyzing the require call
    const requireFunc = eval('require');
    return requireFunc(packageName);
  }

  /**
   * Discover available plugins from static registry
   *
   * Returns lightweight metadata about available plugins without loading them.
   * This improves extension startup time.
   */
  async discoverPlugins(): Promise<PluginMetadataInfo[]> {
    if (this.discoveryCache) {
      return this.discoveryCache;
    }

    try {
      this.discoveryCache = this.pluginRegistry.map((entry) => ({
        id: entry.id,
        name: entry.name,
        version: entry.version,
        description: entry.description,
        author: entry.author,
        filePatterns: entry.filePatterns,
        icon: entry.icon,
        tags: entry.tags,
        priority: entry.priority,
      }));

      console.log(`✅ Discovered ${this.discoveryCache.length} plugins`);
      return this.discoveryCache;
    } catch (error) {
      console.error('❌ Plugin discovery failed:', error);
      throw error;
    }
  }

  /**
   * Load a specific plugin by ID
   *
   * Ensures plugin is installed, then loads it from node_modules using require()
   */
  async loadPlugin(id: string): Promise<IMetadataVisualizer<any> | undefined> {
    // Check cache first
    if (this.pluginCache.has(id)) {
      return this.pluginCache.get(id);
    }

    try {
      // Find plugin in registry
      const pluginInfo = this.pluginRegistry.find(p => p.id === id);
      if (!pluginInfo) {
        console.error(`❌ Plugin ${id} not found in registry`);
        return undefined;
      }

      // Wait for any ongoing installation to complete
      if (this.installationManager.isInstalling(pluginInfo.package)) {
        console.log(`⏳ Waiting for ${pluginInfo.package} installation to complete...`);
        const success = await this.installationManager.waitForInstallation(pluginInfo.package);
        if (!success) {
          console.error(`❌ Installation of ${pluginInfo.package} failed`);
          return undefined;
        }
      }

      // Ensure plugin is installed (will use InstallationManager internally)
      await this.ensurePluginInstalled(pluginInfo);

      // Load plugin from node_modules
      const plugin = await this.requirePlugin(pluginInfo);

      if (plugin) {
        this.pluginCache.set(id, plugin);
        console.log(`✅ Plugin ${id} loaded successfully`);
      }

      return plugin;
    } catch (error) {
      console.error(`❌ Failed to load plugin ${id}:`, error);
      return undefined;
    }
  }

  /**
   * Load multiple plugins by ID
   */
  async loadPlugins(ids: string[]): Promise<IMetadataVisualizer<any>[]> {
    const plugins: IMetadataVisualizer<any>[] = [];

    // Load plugins in parallel for better performance
    const loadPromises = ids.map(async (id) => {
      try {
        const plugin = await this.loadPlugin(id);
        if (plugin) {
          plugins.push(plugin);
        }
      } catch (error) {
        console.error(`Failed to load plugin ${id}:`, error);
        // Continue with other plugins
      }
    });

    await Promise.all(loadPromises);
    return plugins;
  }

  /**
   * Find plugins that can handle a file
   *
   * Uses plugin metadata to determine file support without instantiating plugins.
   */
  async findPluginsForFile(filePath: string): Promise<string[]> {
    const metadata = await this.discoverPlugins();

    const matches = metadata.filter((plugin) => {
      return plugin.filePatterns.some((pattern) => {
        // Handle simple file extensions (like .flexipage-meta.xml)
        if (pattern.startsWith('.') && !pattern.includes('/') && !pattern.includes('*')) {
          return filePath.endsWith(pattern);
        }

        // Handle glob patterns (like **/lwc/**/*.html)
        if (pattern.includes('*')) {
          return this.matchesGlobPattern(filePath, pattern);
        }

        // Fallback to exact match or endsWith for other patterns
        return filePath === pattern || filePath.endsWith(pattern);
      });
    });

    const sorted = matches.sort((a, b) => (b.priority || 0) - (a.priority || 0));
    const result = sorted.map((plugin) => plugin.id);

    if (result.length > 0) {
      console.log(`🎯 Found ${result.length} matching plugins for ${filePath.split('/').pop()}: ${result.join(', ')}`);
    }

    return result;
  }

  /**
   * Ensure a plugin is installed
   */
  private async ensurePluginInstalled(pluginInfo: PluginPackageInfo): Promise<void> {
    const { package: packageName, version } = pluginInfo;

    if (!this.pluginInstaller.isPluginInstalled(packageName, version)) {
      const result = await this.pluginInstaller.installPlugin(pluginInfo);
      if (!result.success) {
        throw new Error(`Failed to install plugin ${packageName}: ${result.error}`);
      }
    }
  }


  /**
   * Load plugin using require() from node_modules
   */
  private async requirePlugin(pluginInfo: PluginPackageInfo): Promise<IMetadataVisualizer<any> | undefined> {
    try {
      // Verify plugin is installed
      const pluginPath = this.pluginInstaller.getPluginPath(pluginInfo.package);
      if (!pluginPath) {
        throw new Error(`Plugin path not found for ${pluginInfo.package}`);
      }

      // Dynamic require using npm package name (avoid webpack static analysis)
      const pluginModule = this.dynamicRequire(pluginInfo.package);

      // Use the exportName from plugin registry
      let PluginClass;
      if (pluginModule[pluginInfo.exportName]) {
        PluginClass = pluginModule[pluginInfo.exportName];
      } else if (pluginModule.default) {
        PluginClass = pluginModule.default;
      } else if (pluginModule[Object.keys(pluginModule)[0]]) {
        // Fallback to first export
        PluginClass = pluginModule[Object.keys(pluginModule)[0]];
      } else {
        const availableExports = Object.keys(pluginModule).join(', ');
        throw new Error(`No valid export found in plugin ${pluginInfo.package}. Expected: ${pluginInfo.exportName}, Available: ${availableExports}`);
      }

      // Validate plugin class before instantiation
      if (typeof PluginClass !== 'function') {
        throw new Error(`Plugin class for ${pluginInfo.package} is not a constructor function. Type: ${typeof PluginClass}`);
      }

      // Instantiate the plugin
      const plugin = new PluginClass();

      // Validate plugin implements required interface
      if (!plugin.metadata || !plugin.metadata.id || !plugin.metadata.name) {
        throw new Error(`Plugin ${pluginInfo.package} does not implement required IMetadataVisualizer interface (missing metadata)`);
      }

      if (!plugin.parser || !plugin.renderer) {
        throw new Error(`Plugin ${pluginInfo.package} does not implement required IMetadataVisualizer interface (missing parser/renderer)`);
      }

      if (typeof plugin.canHandle !== 'function') {
        throw new Error(`Plugin ${pluginInfo.package} does not implement required IMetadataVisualizer interface (missing canHandle method)`);
      }

      return plugin;

    } catch (error) {
      console.error(`❌ Failed to load plugin ${pluginInfo.id}:`, error);
      throw error; // Let caller handle the error
    }
  }

  /**
   * Simple glob pattern matching for common cases
   */
  private matchesGlobPattern(filePath: string, pattern: string): boolean {
    // For LWC patterns, use a simpler approach
    if (pattern.includes('**/lwc/**/*')) {
      const fileExtension = pattern.split('.').pop() || '';
      return filePath.includes('/lwc/') && filePath.endsWith('.' + fileExtension);
    }

    // Convert glob pattern to regex (escape dots first, then handle stars)
    const regexPattern = pattern
      .replace(/\./g, '\\.') // Escape dots first
      .replace(/\*\*/g, '.*') // ** matches any path
      .replace(/\*/g, '[^/]*'); // * matches any filename chars

    const regex = new RegExp(`^${regexPattern}$`);
    return regex.test(filePath);
  }

  /**
   * Get plugin installation statistics
   */
  getInstallationStats(): { total: number; pluginsPath: string } {
    return this.pluginInstaller.getStats();
  }

  /**
   * Install all available plugins
   */
  async installAllPlugins(): Promise<void> {
    console.log(`📦 Installing ${this.pluginRegistry.length} plugins...`);

    // Install plugins in parallel using InstallationManager coordination
    const installPromises = this.pluginRegistry.map(async (pluginInfo) => {
      try {
        const result = await this.pluginInstaller.installPlugin(pluginInfo);
        return { pluginInfo, result };
      } catch (error) {
        console.error(`❌ Failed to install ${pluginInfo.package}:`, error);
        return { pluginInfo, result: { success: false, error: String(error) } };
      }
    });

    const results = await Promise.all(installPromises);
    const successful = results.filter(r => r.result.success).length;
    const total = results.length;

    if (successful === total) {
      console.log(`✅ All plugins installed successfully (${successful}/${total})`);
    } else {
      console.warn(`⚠️ Some plugins failed to install (${successful}/${total} successful)`);

      // Log failed installations
      for (const result of results) {
        if (!result.result.success) {
          console.error(`❌ Failed to install ${result.pluginInfo.id}: ${result.result.error}`);
        }
      }
    }
  }

  /**
   * Cleanup all installed plugins
   */
  async cleanup(): Promise<void> {
    await this.pluginInstaller.cleanup();
    this.pluginCache.clear();
    this.discoveryCache = null;
  }
}