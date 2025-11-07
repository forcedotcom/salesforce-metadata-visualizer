/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IPlatformContext, ILogger } from '../abstractions';
import { IVisualizationPlugin } from '../sdk/contracts/core/IVisualizationPlugin';
import * as path from 'path';
import * as fs from 'fs/promises';

/**
 * Registry of available dynamic plugins
 * Maps file patterns to npm packages that should be loaded
 */
interface DynamicPluginRegistry {
  [filePattern: string]: {
    packageName: string;
    version?: string;
    priority?: number;
  };
}

/**
 * Cache entry for loaded plugins
 */
interface PluginCacheEntry {
  plugin: IVisualizationPlugin;
  packagePath: string;
  loadedAt: Date;
  version: string;
}

/**
 * Development configuration for local plugin paths
 */
interface DevelopmentConfig {
  development: boolean;
  localPlugins: Record<string, string>;
}

/**
 * Dynamic Plugin Loader
 *
 * Responsible for:
 * - Loading plugins at runtime via npm install
 * - Caching loaded plugins
 * - Managing plugin lifecycle for dynamic plugins
 */
export class DynamicPluginLoader {
  private registry: DynamicPluginRegistry = {
    '.object-meta.xml': {
      packageName: 'salesforce-metadata-visualizer-plugin-object',
      version: '^1.0.0',
      priority: 100
    }
  };

  private cache = new Map<string, PluginCacheEntry>();
  private logger: ILogger;
  private context: IPlatformContext;
  private pluginCacheDir: string;
  private devConfig: DevelopmentConfig | null = null;

  constructor(context: IPlatformContext) {
    this.context = context;
    this.logger = context.logger.createChild('DynamicPluginLoader');
    this.pluginCacheDir = path.join(context.storagePath, 'dynamic-plugins');
  }

  /**
   * Initialize the plugin loader
   */
  async initialize(): Promise<void> {
    console.log('🚀 DYNAMIC PLUGIN LOADER: Starting initialization...');
    await this.ensurePluginCacheDir();
    await this.loadDevelopmentConfig();
    this.logger.info('🔌 Dynamic plugin loader initialized');
    this.logger.info(`📁 Plugin cache directory: ${this.pluginCacheDir}`);
    this.logger.info(`⚙️ Current working directory: ${process.cwd()}`);
    if (this.devConfig?.development) {
      this.logger.info('🧪 Development mode: Using local plugin paths');
      Object.entries(this.devConfig.localPlugins).forEach(([packageName, localPath]) => {
        this.logger.info(`  • ${packageName} → ${localPath}`);
      });
    }
    this.logger.info('📋 Registered dynamic plugins:');
    Object.entries(this.registry).forEach(([pattern, config]) => {
      this.logger.info(`  • ${pattern} → ${config.packageName}@${config.version || 'latest'} (priority: ${config.priority || 0})`);
    });
    console.log('✅ DYNAMIC PLUGIN LOADER: Initialization complete');
  }

  /**
   * Check if a file pattern has a dynamic plugin available
   */
  hasDynamicPlugin(filePath: string): boolean {
    const hasPlugin = this.findRegistryEntry(filePath) !== undefined;
    this.logger.debug(`🔍 Checking dynamic plugin for: ${filePath} → ${hasPlugin ? '✅ Available' : '❌ Not found'}`);
    return hasPlugin;
  }

  /**
   * Load a plugin for the given file path
   * Returns cached plugin if available, otherwise downloads and loads
   */
  async loadPlugin(filePath: string): Promise<IVisualizationPlugin | undefined> {
    console.log(`🚀 DYNAMIC LOADER: loadPlugin called for: ${filePath}`);
    const registryEntry = this.findRegistryEntry(filePath);
    if (!registryEntry) {
      console.log(`❌ DYNAMIC LOADER: No registry entry for: ${filePath}`);
      this.logger.debug(`❌ No dynamic plugin registered for: ${filePath}`);
      return undefined;
    }

    const { packageName, version = 'latest' } = registryEntry;
    console.log(`✅ DYNAMIC LOADER: Found registry entry: ${packageName}@${version}`);
    this.logger.info(`🎯 Found dynamic plugin for ${filePath}: ${packageName}@${version}`);

    // Check cache first
    const cacheKey = `${packageName}@${version}`;
    if (this.cache.has(cacheKey)) {
      this.logger.info(`⚡ Using CACHED dynamic plugin: ${cacheKey}`);
      return this.cache.get(cacheKey)!.plugin;
    }

    this.logger.info(`📦 Loading dynamic plugin from npm: ${packageName}@${version}`);

    try {
      // Install and load the plugin
      const pluginPath = await this.installPlugin(packageName, version);
      const plugin = await this.loadPluginFromPath(pluginPath);

      // Initialize plugin
      await plugin.initialize?.(this.context);

      // Cache the plugin
      this.cache.set(cacheKey, {
        plugin,
        packagePath: pluginPath,
        loadedAt: new Date(),
        version
      });

      this.logger.success(`✅ Successfully loaded DYNAMIC plugin: ${packageName}@${version}`);
      this.logger.info(`🔌 Plugin ${plugin.metadata.name} v${plugin.metadata.version} ready for use`);
      return plugin;

    } catch (error: any) {
      this.logger.error(`❌ Failed to load dynamic plugin ${packageName}:`, error);
      throw new Error(`Failed to load plugin ${packageName}: ${error}`);
    }
  }

  /**
   * Get all available dynamic plugins (from registry)
   */
  getAvailablePlugins(): Array<{ pattern: string; packageName: string; version?: string }> {
    return Object.entries(this.registry).map(([pattern, config]) => ({
      pattern,
      packageName: config.packageName,
      version: config.version
    }));
  }

  /**
   * Clear plugin cache
   */
  async clearCache(): Promise<void> {
    this.logger.info('Clearing plugin cache...');
    this.cache.clear();

    try {
      await fs.rm(this.pluginCacheDir, { recursive: true, force: true });
      await this.ensurePluginCacheDir();
      this.logger.success('Plugin cache cleared');
    } catch (error: any) {
      this.logger.error('Failed to clear plugin cache:', error);
    }
  }

  /**
   * Add a plugin to the dynamic registry
   */
  registerDynamicPlugin(pattern: string, packageName: string, version?: string, priority?: number): void {
    this.registry[pattern] = { packageName, version, priority };
    this.logger.info(`Registered dynamic plugin: ${pattern} -> ${packageName}@${version || 'latest'}`);
  }

  /**
   * Find registry entry for file path
   */
  private findRegistryEntry(filePath: string): { packageName: string; version?: string; priority?: number } | undefined {
    const fileName = path.basename(filePath);

    for (const [pattern, config] of Object.entries(this.registry)) {
      if (fileName.endsWith(pattern)) {
        return config;
      }
    }

    return undefined;
  }

  /**
   * Install plugin via npm (or load from local for testing)
   */
  private async installPlugin(packageName: string, version: string): Promise<string> {
    const targetDir = path.join(this.pluginCacheDir, packageName);
    const packagePath = path.join(targetDir, 'node_modules', packageName);

    // Check if already installed
    try {
      await fs.access(packagePath);
      this.logger.info(`📦 Plugin already installed at: ${packagePath}`);
      return packagePath;
    } catch {
      // Plugin not installed, proceed with installation
    }

    // Check for development configuration first
    if (this.devConfig?.development && this.devConfig.localPlugins[packageName]) {
      const localPath = this.devConfig.localPlugins[packageName];
      // Handle both absolute and relative paths
      const absolutePath = path.isAbsolute(localPath)
        ? localPath
        : path.resolve(__dirname, '..', localPath);
      this.logger.info(`🧪 Development mode: Using local plugin at: ${absolutePath}`);

      try {
        await fs.access(path.join(absolutePath, 'dist', 'index.js'));
        this.logger.success(`✅ Local development plugin found at: ${absolutePath}`);
        return absolutePath;
      } catch (localError: any) {
        this.logger.error(`❌ Local development plugin not found at: ${absolutePath}`);
        this.logger.error(`Error: ${localError.message}`);
        throw new Error(`Development plugin not available: ${packageName} at ${absolutePath}`);
      }
    }

    this.logger.info(`🔽 Installing dynamic plugin via npm: ${packageName}@${version}`);
    this.logger.info(`📁 Installation directory: ${targetDir}`);

    // Ensure target directory exists
    await fs.mkdir(targetDir, { recursive: true });

    // Create minimal package.json for npm install
    const tempPackageJson = {
      name: 'temp-plugin-installer',
      version: '1.0.0',
      private: true
    };

    await fs.writeFile(
      path.join(targetDir, 'package.json'),
      JSON.stringify(tempPackageJson, null, 2)
    );

    // Install the plugin package
    const { spawn } = require('child_process');

    return new Promise((resolve, reject) => {
      const npmProcess = spawn('npm', ['install', `${packageName}@${version}`, '--registry', 'http://localhost:4873'], {
        cwd: targetDir,
        stdio: 'pipe'
      });

      let stdout = '';
      let stderr = '';

      npmProcess.stdout?.on('data', (data: Buffer) => {
        stdout += data.toString();
      });

      npmProcess.stderr?.on('data', (data: Buffer) => {
        stderr += data.toString();
      });

      npmProcess.on('close', (code: number) => {
        if (code === 0) {
          this.logger.success(`✅ npm install completed successfully for ${packageName}`);
          this.logger.info(`📦 Plugin installed at: ${packagePath}`);
          resolve(packagePath);
        } else {
          this.logger.error(`❌ npm install failed for ${packageName}. Exit code: ${code}`);
          this.logger.error(`stdout: ${stdout}`);
          this.logger.error(`stderr: ${stderr}`);
          reject(new Error(`npm install failed with exit code ${code}`));
        }
      });

      npmProcess.on('error', (error: Error) => {
        this.logger.error(`Failed to spawn npm process:`, error);
        reject(error);
      });
    });
  }

  /**
   * Load plugin from installed path
   */
  private async loadPluginFromPath(pluginPath: string): Promise<IVisualizationPlugin> {
    this.logger.info(`🔧 Loading plugin module from: ${pluginPath}`);

    try {
      const mainFile = path.join(pluginPath, 'dist', 'index.js');
      this.logger.info(`📄 Plugin main file: ${mainFile}`);

      // Use Node.js native require to avoid webpack bundling issues
      // eval('require') prevents webpack from interfering with dynamic module loading
      const nodeRequire = eval('require');

      // Clear require cache to ensure fresh load
      delete nodeRequire.cache[nodeRequire.resolve(mainFile)];

      // Load the plugin module using native Node.js require
      const pluginModule = nodeRequire(mainFile);
      this.logger.info(`📋 Plugin module loaded. Available exports: ${Object.keys(pluginModule).join(', ')}`);

      // Plugin should export createPlugin function or PLUGIN_INFO
      if (pluginModule.createPlugin && typeof pluginModule.createPlugin === 'function') {
        this.logger.success(`✅ Found createPlugin function, creating instance...`);
        const instance = pluginModule.createPlugin();
        this.logger.info(`🔌 Plugin instance created: ${instance.metadata?.name || 'Unknown'}`);
        return instance;
      } else if (pluginModule.PLUGIN_INFO?.createPlugin) {
        this.logger.success(`✅ Found PLUGIN_INFO.createPlugin, creating instance...`);
        const instance = pluginModule.PLUGIN_INFO.createPlugin();
        this.logger.info(`🔌 Plugin instance created: ${instance.metadata?.name || 'Unknown'}`);
        return instance;
      } else if (pluginModule.default?.createPlugin) {
        this.logger.success(`✅ Found default.createPlugin, creating instance...`);
        const instance = pluginModule.default.createPlugin();
        this.logger.info(`🔌 Plugin instance created: ${instance.metadata?.name || 'Unknown'}`);
        return instance;
      } else {
        const availableExports = Object.keys(pluginModule);
        this.logger.error(`❌ Plugin does not export createPlugin function. Available exports: ${availableExports.join(', ')}`);
        throw new Error('Plugin does not export a createPlugin function');
      }
    } catch (error: any) {
      this.logger.error(`❌ Failed to load plugin from ${pluginPath}:`, error);
      throw error;
    }
  }

  /**
   * Load development configuration if in development environment
   */
  private async loadDevelopmentConfig(): Promise<void> {
    const nodeEnv = process.env.NODE_ENV || 'development';
    const isProduction = nodeEnv === 'production';

    if (isProduction) {
      this.logger.debug('🏭 Production mode: Skipping development config');
      this.devConfig = null;
      return;
    }

    try {
      const configPath = path.join(__dirname, '../../framework/dist/plugin-dev.config.json');
      const configContent = await fs.readFile(configPath, 'utf-8');
      this.devConfig = JSON.parse(configContent) as DevelopmentConfig;
      this.logger.info(`🛠️ Development config loaded from: ${configPath} (NODE_ENV=${nodeEnv})`);
    } catch (error: any) {
      this.logger.debug(`No development config found: ${error.message}`);
      this.devConfig = null;
    }
  }

  /**
   * Ensure plugin cache directory exists
   */
  private async ensurePluginCacheDir(): Promise<void> {
    try {
      await fs.mkdir(this.pluginCacheDir, { recursive: true });
    } catch (error: any) {
      this.logger.error('Failed to create plugin cache directory:', error);
      throw error;
    }
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    this.logger.info('Disposing dynamic plugin loader...');

    // Dispose all cached plugins
    for (const [key, entry] of this.cache.entries()) {
      try {
        entry.plugin.dispose?.();
      } catch (error: any) {
        this.logger.error(`Error disposing plugin ${key}:`, error);
      }
    }

    this.cache.clear();
    this.logger.info('Dynamic plugin loader disposed');
  }
}