/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import * as vscode from 'vscode';
import { IMetadataVisualizer } from '../sdk/contracts/IMetadataVisualizer';
import { Logger } from '../sdk/utils/logger';

/**
 * Manages plugin lifecycle and registry
 * Responsible for loading, initializing, and managing visualizer plugins
 */
export class PluginManager {
  private plugins: Map<string, IMetadataVisualizer> = new Map();
  private context: vscode.ExtensionContext;
  private logger: Logger;

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
    this.logger = new Logger('PluginManager');
  }

  /**
   * Register a plugin
   * @param plugin The visualizer plugin to register
   */
  async register(plugin: IMetadataVisualizer): Promise<void> {
    try {
      // Check if plugin is enabled in settings
      if (!this.isPluginEnabled(plugin.metadata.id)) {
        this.logger.info(`Plugin ${plugin.metadata.id} is disabled in settings, skipping`);
        return;
      }

      // Check if plugin with same ID already exists
      if (this.plugins.has(plugin.metadata.id)) {
        this.logger.warn(
          `Plugin with id '${plugin.metadata.id}' is already registered. Overwriting.`
        );
        // Dispose old plugin
        const oldPlugin = this.plugins.get(plugin.metadata.id);
        oldPlugin?.dispose?.();
      }

      // Initialize plugin
      if (plugin.initialize) {
        await plugin.initialize(this.context);
      }

      // Store in registry
      this.plugins.set(plugin.metadata.id, plugin);

      this.logger.success(
        `Registered plugin: ${plugin.metadata.name} v${plugin.metadata.version} by ${plugin.metadata.author}`
      );
    } catch (error) {
      this.logger.error(`Failed to register plugin ${plugin.metadata.id}:`, error);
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
        this.logger.info(`Unregistered plugin: ${pluginId}`);
      } catch (error) {
        this.logger.error(`Failed to unregister plugin ${pluginId}:`, error);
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
        this.logger.error(`Error checking if plugin ${plugin.metadata.id} can handle file:`, error);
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
    this.logger.debug(
      `Selected ${selected.metadata.id} (priority: ${selected.metadata.priority ?? 0}) for ${filePath}`
    );

    // Log info if multiple plugins match (helps debugging)
    if (candidates.length > 1) {
      this.logger.info(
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
    const config = vscode.workspace.getConfiguration('salesforceMetadataVisualizer');
    const enabledPlugins: string[] = config.get('enabledPlugins', ['*']);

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
    this.logger.info('Reloading all plugins...');

    const pluginIds = Array.from(this.plugins.keys());
    const plugins = Array.from(this.plugins.values());

    // Dispose all
    pluginIds.forEach((id) => this.unregister(id));

    // Re-register all
    for (const plugin of plugins) {
      try {
        await this.register(plugin);
      } catch (error) {
        this.logger.error(`Failed to reload plugin ${plugin.metadata.id}:`, error);
      }
    }

    this.logger.success(`Reloaded ${this.plugins.size} plugins`);
  }

  /**
   * Dispose all plugins
   */
  dispose(): void {
    this.logger.info('Disposing all plugins...');
    this.plugins.forEach((plugin, id) => {
      try {
        plugin.dispose?.();
      } catch (error) {
        this.logger.error(`Error disposing plugin ${id}:`, error);
      }
    });
    this.plugins.clear();
    this.logger.info('All plugins disposed');
  }
}
