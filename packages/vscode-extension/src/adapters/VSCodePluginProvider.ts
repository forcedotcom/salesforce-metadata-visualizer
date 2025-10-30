/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

import {
  IPluginProvider,
  IMetadataVisualizer,
  PluginMetadataInfo,
} from 'salesforce-metadata-visualizer-core';
import {
  getAllPluginEntries,
  loadPlugin as loadPluginFromRegistry,
} from 'salesforce-metadata-plugins-visualizer';

/**
 * VS Code plugin provider
 *
 * Uses lazy loading to improve extension startup time by loading plugins only when needed.
 *
 * Responsibilities:
 * - Discover plugins without loading them (fast startup)
 * - Load plugins on demand when files are opened
 *
 * Not responsible for:
 * - Validation (framework does this)
 * - Initialization (framework does this)
 * - Registration (framework does this)
 * - Error handling (framework does this)
 */
export class VSCodePluginProvider implements IPluginProvider {
  private pluginCache = new Map<string, IMetadataVisualizer<any>>();
  private discoveryCache: PluginMetadataInfo[] | null = null;

  /**
   * Discover available plugins without instantiating them
   *
   * Returns lightweight metadata about available plugins without loading them.
   * This improves extension startup time.
   *
   * Results are cached after first call for performance.
   */
  async discoverPlugins(): Promise<PluginMetadataInfo[]> {
    console.log('🔍 VSCodePluginProvider.discoverPlugins() called');

    if (this.discoveryCache) {
      console.log(`✅ Returning cached plugins: ${this.discoveryCache.length} plugins`);
      return this.discoveryCache;
    }

    try {
      console.log('📥 Loading plugin entries...');
      const entries = getAllPluginEntries();
      console.log(`📦 Raw plugin entries loaded: ${entries.length} entries`);

      this.discoveryCache = entries.map((entry: any) => ({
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

      console.log(
        `✅ Plugin discovery successful: ${this.discoveryCache.length} plugins discovered`
      );
      this.discoveryCache.forEach((plugin) => {
        console.log(
          `  - ${plugin.id}: ${plugin.name} (patterns: ${plugin.filePatterns.join(', ')})`
        );
      });

      return this.discoveryCache;
    } catch (error) {
      console.error('❌ Error in discoverPlugins():', error);
      throw error;
    }
  }

  /**
   * Load a specific plugin by ID
   *
   * Loads and returns a plugin instance on demand with caching.
   * Plugins are only loaded when needed.
   */
  async loadPlugin(id: string): Promise<IMetadataVisualizer<any> | undefined> {
    // Check cache first
    if (this.pluginCache.has(id)) {
      return this.pluginCache.get(id);
    }

    try {
      const plugin = await loadPluginFromRegistry(id);
      if (plugin) {
        this.pluginCache.set(id, plugin);
      }
      return plugin;
    } catch (error) {
      console.error(`Failed to load plugin ${id}:`, error);
      return undefined;
    }
  }

  /**
   * Load multiple plugins by ID
   *
   * Loads multiple plugin instances on demand with caching.
   * More efficient than calling loadPlugin() multiple times.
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
   * Check if a plugin can handle a file without loading it
   *
   * Uses plugin metadata to determine file support without instantiating plugins.
   * This is much faster than loading plugins and calling canHandle().
   */
  async findPluginsForFile(filePath: string): Promise<string[]> {
    console.log(`🔍 VSCodePluginProvider.findPluginsForFile() called for: ${filePath}`);

    const metadata = await this.discoverPlugins();
    console.log(`📋 Checking ${metadata.length} plugins for file compatibility...`);

    const matches = metadata.filter((plugin) => {
      const pluginMatches = plugin.filePatterns.some((pattern) => {
        // Handle simple file extensions (like .flexipage-meta.xml)
        if (pattern.startsWith('.') && !pattern.includes('/') && !pattern.includes('*')) {
          const matches = filePath.endsWith(pattern);
          console.log(`  📄 ${plugin.id}: ${pattern} -> ${matches ? '✅' : '❌'}`);
          return matches;
        }

        // Handle glob patterns (like **/lwc/**/*.html)
        if (pattern.includes('*')) {
          const matches = this.matchesGlobPattern(filePath, pattern);
          console.log(`  🌐 ${plugin.id}: ${pattern} -> ${matches ? '✅' : '❌'}`);
          return matches;
        }

        // Fallback to exact match or endsWith for other patterns
        const matches = filePath === pattern || filePath.endsWith(pattern);
        console.log(`  🔄 ${plugin.id}: ${pattern} -> ${matches ? '✅' : '❌'}`);
        return matches;
      });

      return pluginMatches;
    });

    const sorted = matches.sort((a, b) => (b.priority || 0) - (a.priority || 0));
    const result = sorted.map((plugin) => plugin.id);

    console.log(`🎯 Found ${result.length} matching plugins: [${result.join(', ')}]`);

    return result;
  }

  /**
   * Simple glob pattern matching for common cases
   * Supports patterns like lwc files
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
}
