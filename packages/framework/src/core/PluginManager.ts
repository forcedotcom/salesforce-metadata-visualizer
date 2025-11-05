/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import { IPlatformContext } from '../abstractions';
import { IMetadataVisualizer } from '../sdk/contracts/IMetadataVisualizer';

/**
 * Manages plugin lifecycle and registry
 * Responsible for loading, initializing, and managing visualizer plugins
 *
 * Now platform-agnostic - works with any platform context (VS Code, Node, Browser)
 */
export class PluginManager {
  private plugins: Map<string, IMetadataVisualizer> = new Map();
  private context: IPlatformContext;

  constructor(context: IPlatformContext) {
    this.context = context;
    this.context.logger.info('PluginManager initialized');
  }

  /**
   * Load plugins from platform provider
   *
   * Framework is responsible for:
   * - Getting plugins from platform provider
   * - Validating plugin structure
   * - Checking if plugins are enabled in config
   * - Initializing plugins with context
   * - Registering plugins
   * - Error handling and logging
   * - Lifecycle management
   *
   * Platform is responsible for:
   * - Providing plugin instances (via IPluginProvider)
   *
   * @returns Number of successfully loaded plugins
   */
  async loadPlugins(): Promise<number> {
    const logger = this.context.logger.createChild('PluginManager');

    try {
      // 1. Get plugins from platform provider (platform-specific)
      logger.info('Loading plugins from platform provider...');
      const plugins = this.context.pluginProvider.getPlugins();

      if (!plugins || plugins.length === 0) {
        logger.warn('No plugins provided by platform');
        return 0;
      }

      logger.info(`Received ${plugins.length} plugin(s) from provider`);

      // 2. Validate, initialize, and register plugins (framework logic)
      let loadedCount = 0;
      const errors: Array<{ pluginId: string; error: string }> = [];

      for (const pluginCandidate of plugins) {
        try {
          // Validate plugin structure
          if (!this.validatePlugin(pluginCandidate)) {
            const id = (pluginCandidate as any)?.metadata?.id || 'unknown';
            logger.warn(`Invalid plugin structure: ${id}`);
            errors.push({ pluginId: id, error: 'Invalid plugin structure' });
            continue;
          }

          // TypeScript now knows pluginCandidate is IMetadataVisualizer
          const plugin = pluginCandidate;

          // Check if enabled in config
          if (!this.isPluginEnabled(plugin.metadata.id)) {
            logger.info(`Plugin ${plugin.metadata.id} is disabled in settings`);
            continue;
          }

          // Check for duplicate
          if (this.plugins.has(plugin.metadata.id)) {
            logger.warn(`Plugin ${plugin.metadata.id} is already registered, skipping`);
            continue;
          }

          // Initialize with platform context
          if (plugin.initialize) {
            await plugin.initialize(this.context);
          }

          // Register in map
          this.plugins.set(plugin.metadata.id, plugin);

          loadedCount++;
          logger.success(
            `✅ Loaded: ${plugin.metadata.name} v${plugin.metadata.version} (${plugin.metadata.id})`
          );
        } catch (error) {
          const pluginId = (pluginCandidate as any)?.metadata?.id || 'unknown';
          const errorMsg = error instanceof Error ? error.message : String(error);
          logger.error(`Failed to load plugin ${pluginId}: ${errorMsg}`);
          errors.push({ pluginId, error: errorMsg });
        }
      }

      // Log summary
      if (errors.length > 0) {
        logger.warn(
          `Failed to load ${errors.length} plugin(s): ${errors.map((e) => e.pluginId).join(', ')}`
        );
      }

      logger.success(`✅ Successfully loaded ${loadedCount}/${plugins.length} plugin(s)`);
      return loadedCount;
    } catch (error) {
      logger.error(
        'Fatal error loading plugins:',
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
   * Find the best plugin that can handle the given file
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
   */
  isSupportedFile(filePath: string): boolean {
    return this.findPluginForFile(filePath) !== undefined;
  }

  /**
   * Get list of all supported file patterns
   */
  getSupportedFilePatterns(): string[] {
    const patterns = new Set<string>();
    this.plugins.forEach((plugin) => {
      plugin.metadata.filePatterns.forEach((pattern) => patterns.add(pattern));
    });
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
  getStatistics() {
    const stats = {
      totalPlugins: this.plugins.size,
      pluginsByAuthor: new Map<string, number>(),
      supportedPatterns: this.getSupportedFilePatterns().length,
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
