/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import { IPlatformContext, PluginMetadataInfo } from '../abstractions';
import { IMetadataVisualizer } from '../sdk/contracts/IMetadataVisualizer';

/**
 * Manages plugin lifecycle and registry
 * Responsible for loading, initializing, and managing visualizer plugins
 *
 * Uses lazy loading to improve extension startup time by loading plugins only when needed.
 */
export class PluginManager {
  private plugins: Map<string, IMetadataVisualizer> = new Map();
  private pluginMetadata: Map<string, PluginMetadataInfo> = new Map();
  private context: IPlatformContext;

  constructor(context: IPlatformContext) {
    this.context = context;
    this.context.logger.info('PluginManager initialized');
  }

  /**
   * Initialize plugin discovery
   *
   * Discovers available plugins without loading them, improving startup performance.
   * Use this for fast extension initialization, then load plugins on demand.
   *
   * @returns Number of discovered plugins
   */
  async discoverPlugins(): Promise<number> {
    const logger = this.context.logger.createChild('PluginManager');

    try {
      logger.info('Discovering available plugins...');

      if (!this.context.pluginProvider.discoverPlugins) {
        throw new Error('Plugin provider does not support plugin discovery');
      }

      const metadata = await this.context.pluginProvider.discoverPlugins();

      // Store metadata for fast lookups
      this.pluginMetadata.clear();
      let enabledCount = 0;

      for (const meta of metadata) {
        // Check if enabled in config (fast check, no loading)
        if (this.isPluginEnabled(meta.id)) {
          this.pluginMetadata.set(meta.id, meta);
          enabledCount++;
        }
      }

      logger.success(`✅ Discovered ${enabledCount}/${metadata.length} enabled plugin(s)`);
      return enabledCount;
    } catch (error) {
      logger.error(
        'Failed to discover plugins:',
        error instanceof Error ? error : new Error(String(error))
      );
      throw error;
    }
  }

  /**
   * Validate plugin structure
   * @param plugin Plugin to validate
   * @returns true if plugin is valid
   */
  private validatePlugin(plugin: any): plugin is IMetadataVisualizer {
    if (!plugin) {
      return false;
    }

    // Check metadata
    if (!plugin.metadata) {
      return false;
    }

    if (!plugin.metadata.id || typeof plugin.metadata.id !== 'string') {
      return false;
    }

    if (!plugin.metadata.name || typeof plugin.metadata.name !== 'string') {
      return false;
    }

    if (
      !plugin.metadata.filePatterns ||
      !Array.isArray(plugin.metadata.filePatterns) ||
      plugin.metadata.filePatterns.length === 0
    ) {
      return false;
    }

    // Check required properties
    if (!plugin.parser) {
      return false;
    }

    if (!plugin.renderer) {
      return false;
    }

    if (typeof plugin.canHandle !== 'function') {
      return false;
    }

    return true;
  }

  /**
   * Register a plugin
   * @param plugin The visualizer plugin to register
   */
  async register(plugin: IMetadataVisualizer): Promise<void> {
    try {
      // Check if plugin is enabled in settings
      if (!this.isPluginEnabled(plugin.metadata.id)) {
        this.context.logger.info(`Plugin ${plugin.metadata.id} is disabled in settings, skipping`);
        return;
      }

      // Check if plugin with same ID already exists
      if (this.plugins.has(plugin.metadata.id)) {
        this.context.logger.warn(
          `Plugin with id '${plugin.metadata.id}' is already registered. Overwriting.`
        );
        // Dispose old plugin
        const oldPlugin = this.plugins.get(plugin.metadata.id);
        oldPlugin?.dispose?.();
      }

      // Initialize plugin with platform context
      if (plugin.initialize) {
        await plugin.initialize(this.context);
      }

      // Store in registry
      this.plugins.set(plugin.metadata.id, plugin);

      this.context.logger.success(
        `Registered plugin: ${plugin.metadata.name} v${plugin.metadata.version} by ${plugin.metadata.author}`
      );
    } catch (error) {
      this.context.logger.error(`Failed to register plugin ${plugin.metadata.id}:`, error);
      throw error;
    }
  }

  /**
   * Unregister a plugin
   */
  unregister(pluginId: string): void {
    const plugin = this.plugins.get(pluginId);
    if (plugin) {
      try {
        plugin.dispose?.();
        this.plugins.delete(pluginId);
        this.context.logger.info(`Unregistered plugin: ${pluginId}`);
      } catch (error) {
        this.context.logger.error(`Failed to unregister plugin ${pluginId}:`, error);
      }
    }
  }

  /**
   * Find and load the best plugin that can handle the given file
   *
   * This discovers which plugins can handle the file without loading them,
   * then loads only the best matching plugin.
   *
   * @param filePath - File path to find plugin for
   * @returns Promise resolving to plugin instance, or undefined if none found
   */
  async loadPluginForFile(filePath: string): Promise<IMetadataVisualizer | undefined> {
    const logger = this.context.logger.createChild('PluginManager');

    try {
      logger.debug(`Loading plugin for file: ${filePath}`);

      // Fast path: check if plugin already loaded
      const existingPlugin = this.findPluginForFile(filePath);
      if (existingPlugin) {
        logger.debug(`Found cached plugin: ${existingPlugin.metadata.id}`);
        return existingPlugin;
      }

      // Discover and load plugin
      if (!this.context.pluginProvider.findPluginsForFile) {
        throw new Error('Plugin provider does not support plugin discovery');
      }

      logger.debug(`Finding plugins for ${filePath}...`);

      // Find candidate plugins (fast metadata check)
      const candidateIds = await this.context.pluginProvider.findPluginsForFile(filePath);

      if (candidateIds.length === 0) {
        logger.debug(`No plugins can handle ${filePath}`);
        return undefined;
      }

      // Load the first (highest priority) plugin
      const selectedId = candidateIds[0];
      logger.debug(`Loading plugin ${selectedId} for ${filePath}...`);

      const plugin = await this.loadPlugin(selectedId);

      if (plugin && plugin.canHandle(filePath)) {
        logger.debug(`Successfully loaded plugin: ${selectedId}`);
        if (candidateIds.length > 1) {
          logger.info(
            `Multiple plugins can handle ${filePath}: ${candidateIds.join(', ')} - selected ${selectedId}`
          );
        }
        return plugin;
      } else {
        logger.warn(`Loaded plugin ${selectedId} but it cannot handle file: ${filePath}`);
        return undefined;
      }
    } catch (error) {
      logger.error(`Failed to load plugin for ${filePath}:`, error);
      return undefined;
    }
  }

  /**
   * Load a specific plugin by ID
   *
   * Loads and registers a plugin on demand with caching.
   */
  async loadPlugin(id: string): Promise<IMetadataVisualizer | undefined> {
    const logger = this.context.logger.createChild('PluginManager');

    try {
      logger.debug(`Loading plugin: ${id}`);

      // Check if already loaded
      if (this.plugins.has(id)) {
        const cached = this.plugins.get(id);
        logger.debug(`Plugin ${id} already loaded from cache`);
        return cached;
      }

      // Check if plugin is enabled
      if (!this.isPluginEnabled(id)) {
        logger.info(`Plugin ${id} is disabled in settings`);
        return undefined;
      }

      // Load via platform provider
      if (!this.context.pluginProvider.loadPlugin) {
        throw new Error('Plugin provider does not support plugin loading');
      }

      logger.debug(`Loading plugin ${id}...`);

      const plugin = await this.context.pluginProvider.loadPlugin(id);

      if (!plugin) {
        logger.warn(`Plugin ${id} not found`);
        return undefined;
      }

      // Validate and register
      await this.register(plugin);

      logger.debug(`Plugin ${id} successfully loaded and registered`);
      return plugin;
    } catch (error) {
      logger.error(`Failed to load plugin ${id}:`, error);
      return undefined;
    }
  }

  /**
   * Find the best plugin that can handle the given file (LEGACY - synchronous)
   *
   * @deprecated Use loadPluginForFile() for lazy loading
   *
   * Returns the plugin with highest priority, or first matching if priorities are equal
   */
  findPluginForFile(filePath: string): IMetadataVisualizer | undefined {
    const candidates = Array.from(this.plugins.values()).filter((plugin) => {
      try {
        return plugin.canHandle(filePath);
      } catch (error) {
        this.context.logger.error(
          `Error checking if plugin ${plugin.metadata.id} can handle file:`,
          error
        );
        return false;
      }
    });

    if (candidates.length === 0) {
      return undefined;
    }

    // Sort by priority (higher priority first), maintaining registration order for equal priorities
    const sorted = candidates.sort((a, b) => {
      const priorityA = a.metadata.priority ?? 0;
      const priorityB = b.metadata.priority ?? 0;
      return priorityB - priorityA; // Higher priority comes first
    });

    const selected = sorted[0];
    this.context.logger.debug(
      `Selected ${selected.metadata.id} (priority: ${selected.metadata.priority ?? 0}) for ${filePath}`
    );

    // Log info if multiple plugins match (helps debugging)
    if (candidates.length > 1) {
      this.context.logger.info(
        `Multiple plugins can handle ${filePath}: ${candidates
          .map((c) => `${c.metadata.id} (priority: ${c.metadata.priority ?? 0})`)
          .join(', ')} - selected highest priority`
      );
    }

    return selected;
  }

  /**
   * Get plugin by ID
   */
  getPlugin(pluginId: string): IMetadataVisualizer | undefined {
    return this.plugins.get(pluginId);
  }

  /**
   * Get all registered plugins
   */
  getAllPlugins(): IMetadataVisualizer[] {
    return Array.from(this.plugins.values());
  }

  /**
   * Get plugins by tag
   */
  getPluginsByTag(tag: string): IMetadataVisualizer[] {
    return Array.from(this.plugins.values()).filter((plugin) =>
      plugin.metadata.tags?.includes(tag)
    );
  }

  /**
   * Check if any plugin can handle the file
   *
   * Uses fast metadata checks without loading plugins.
   */
  async isSupportedFile(filePath: string): Promise<boolean> {
    if (!this.context.pluginProvider.findPluginsForFile) {
      throw new Error('Plugin provider does not support plugin discovery');
    }

    try {
      const candidateIds = await this.context.pluginProvider.findPluginsForFile(filePath);
      return candidateIds.length > 0;
    } catch (error) {
      this.context.logger.error(`Error checking file support via metadata: ${error}`);
      return false;
    }
  }

  /**
   * Get list of all supported file patterns
   *
   * Uses plugin metadata without loading plugins.
   */
  async getSupportedFilePatterns(): Promise<string[]> {
    const patterns = new Set<string>();

    // Use metadata for lazy loading
    if (this.pluginMetadata.size > 0) {
      this.pluginMetadata.forEach((meta) => {
        meta.filePatterns.forEach((pattern) => patterns.add(pattern));
      });
    } else {
      // If no metadata cached, discover plugins first
      try {
        await this.discoverPlugins();
        this.pluginMetadata.forEach((meta) => {
          meta.filePatterns.forEach((pattern) => patterns.add(pattern));
        });
      } catch (error) {
        this.context.logger.error('Failed to discover plugins for patterns:', error);
      }
    }

    return Array.from(patterns);
  }

  /**
   * Check if plugin is enabled in settings
   */
  private isPluginEnabled(pluginId: string): boolean {
    const enabledPlugins: string[] = this.context.config.get('enabledPlugins', ['*']) || ['*'];

    // '*' means all plugins are enabled
    if (enabledPlugins.includes('*')) {
      return true;
    }

    // Check if specific plugin is enabled
    return enabledPlugins.includes(pluginId);
  }

  /**
   * Get plugin statistics
   */
  async getStatistics() {
    const patterns = await this.getSupportedFilePatterns();
    const stats = {
      totalPlugins: this.plugins.size,
      pluginsByAuthor: new Map<string, number>(),
      supportedPatterns: patterns.length,
    };

    this.plugins.forEach((plugin) => {
      const author = plugin.metadata.author;
      stats.pluginsByAuthor.set(author, (stats.pluginsByAuthor.get(author) || 0) + 1);
    });

    return stats;
  }

  /**
   * Reload all plugins
   */
  async reloadAll(): Promise<void> {
    this.context.logger.info('Reloading all plugins...');

    const pluginIds = Array.from(this.plugins.keys());
    const plugins = Array.from(this.plugins.values());

    // Dispose all
    pluginIds.forEach((id) => this.unregister(id));

    // Re-register all
    for (const plugin of plugins) {
      try {
        await this.register(plugin);
      } catch (error) {
        this.context.logger.error(`Failed to reload plugin ${plugin.metadata.id}:`, error);
      }
    }

    this.context.logger.success(`Reloaded ${this.plugins.size} plugins`);
  }

  /**
   * Dispose all plugins
   */
  dispose(): void {
    this.context.logger.info('Disposing all plugins...');
    this.plugins.forEach((plugin, id) => {
      try {
        plugin.dispose?.();
      } catch (error) {
        this.context.logger.error(`Error disposing plugin ${id}:`, error);
      }
    });
    this.plugins.clear();
    this.context.logger.info('All plugins disposed');
  }
}
