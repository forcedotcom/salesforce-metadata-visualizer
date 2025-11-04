/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import { IPlatformContext } from '../abstractions';
import { IMetadataVisualizer } from '../sdk/contracts/legacy/IMetadataVisualizer';
import { IVisualizationPlugin } from '../sdk/contracts/core/IVisualizationPlugin';
import { IPreviewPlugin } from '../sdk/contracts/core/IPreviewPlugin';

/**
 * Manages plugin lifecycle and registry
 * Responsible for loading, initializing, and managing visualizer and previewer plugins
 *
 * Now platform-agnostic - works with any platform context (VS Code, Node, Browser)
 */
export class PluginManager {
  // Separate registries for visualizer and previewer plugins
  private visualizerPlugins: Map<string, IVisualizationPlugin> = new Map();
  private previewerPlugins: Map<string, IPreviewPlugin> = new Map();

  // Legacy registry for backward compatibility (will be removed in Phase 2)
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
   * - Registering plugins in separate registries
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
      logger.info('Loading plugins from platform provider...');

      let visualizerPlugins: IVisualizationPlugin[] = [];
      let previewerPlugins: IPreviewPlugin[] = [];

      // Get visualizer plugins if provider is available
      if (this.context.visualizerPluginProvider) {
        visualizerPlugins = this.context.visualizerPluginProvider.getVisualizerPlugins();
        logger.info(`Received ${visualizerPlugins.length} visualizer plugin(s) from provider`);
      }

      // Get previewer plugins if provider is available
      if (this.context.previewerPluginProvider) {
        previewerPlugins = this.context.previewerPluginProvider.getPreviewerPlugins();
        logger.info(`Received ${previewerPlugins.length} previewer plugin(s) from provider`);
      }

      const totalPlugins = visualizerPlugins.length + previewerPlugins.length;

      if (totalPlugins === 0) {
        logger.warn('No plugins provided by platform');
        return 0;
      }

      // Load visualizer plugins
      let loadedVisualizers = 0;
      let loadedPreviewers = 0;
      const errors: Array<{ pluginId: string; error: string; type: string }> = [];

      // Register visualizer plugins
      for (const pluginCandidate of visualizerPlugins) {
        try {
          if (!this.validateVisualizerPlugin(pluginCandidate)) {
            const id = (pluginCandidate as any)?.metadata?.id || 'unknown';
            logger.warn(`Invalid visualizer plugin structure: ${id}`);
            errors.push({ pluginId: id, error: 'Invalid plugin structure', type: 'visualizer' });
            continue;
          }

          const plugin = pluginCandidate;

          if (!this.isPluginEnabled(plugin.metadata.id)) {
            logger.info(`Visualizer plugin ${plugin.metadata.id} is disabled in settings`);
            continue;
          }

          if (this.visualizerPlugins.has(plugin.metadata.id)) {
            logger.warn(`Visualizer plugin ${plugin.metadata.id} is already registered, skipping`);
            continue;
          }

          if (plugin.initialize) {
            await plugin.initialize(this.context);
          }

          this.visualizerPlugins.set(plugin.metadata.id, plugin);
          loadedVisualizers++;
          logger.success(
            `✅ Loaded visualizer: ${plugin.metadata.name} v${plugin.metadata.version} (${plugin.metadata.id})`
          );
        } catch (error) {
          const pluginId = pluginCandidate?.metadata?.id || 'unknown';
          const errorMsg = error instanceof Error ? error.message : String(error);
          logger.error(`Failed to load visualizer plugin ${pluginId}: ${errorMsg}`);
          errors.push({ pluginId, error: errorMsg, type: 'visualizer' });
        }
      }

      // Register previewer plugins
      for (const pluginCandidate of previewerPlugins) {
        try {
          if (!this.validatePreviewerPlugin(pluginCandidate)) {
            const id = (pluginCandidate as any)?.metadata?.id || 'unknown';
            logger.warn(`Invalid previewer plugin structure: ${id}`);
            errors.push({ pluginId: id, error: 'Invalid plugin structure', type: 'previewer' });
            continue;
          }

          const plugin = pluginCandidate;

          if (!this.isPluginEnabled(plugin.metadata.id)) {
            logger.info(`Previewer plugin ${plugin.metadata.id} is disabled in settings`);
            continue;
          }

          if (this.previewerPlugins.has(plugin.metadata.id)) {
            logger.warn(`Previewer plugin ${plugin.metadata.id} is already registered, skipping`);
            continue;
          }

          if (plugin.initialize) {
            await plugin.initialize(this.context);
          }

          this.previewerPlugins.set(plugin.metadata.id, plugin);
          loadedPreviewers++;
          logger.success(
            `✅ Loaded previewer: ${plugin.metadata.name} v${plugin.metadata.version} (${plugin.metadata.id})`
          );
        } catch (error) {
          const pluginId = pluginCandidate?.metadata?.id || 'unknown';
          const errorMsg = error instanceof Error ? error.message : String(error);
          logger.error(`Failed to load previewer plugin ${pluginId}: ${errorMsg}`);
          errors.push({ pluginId, error: errorMsg, type: 'previewer' });
        }
      }

      // Log summary
      if (errors.length > 0) {
        logger.warn(
          `Failed to load ${errors.length} plugin(s): ${errors.map((e) => `${e.pluginId} (${e.type})`).join(', ')}`
        );
      }

      logger.success(
        `✅ Successfully loaded ${loadedVisualizers} visualizer(s) and ${loadedPreviewers} previewer(s) (${loadedVisualizers + loadedPreviewers}/${totalPlugins} total)`
      );
      return loadedVisualizers + loadedPreviewers;
    } catch (error) {
      this.context.logger.error(
        'Fatal error loading plugins:',
        error instanceof Error ? error : new Error(String(error))
      );
      throw error;
    }
  }

  /**
   * Validate visualizer plugin structure
   * @param plugin Plugin to validate
   * @returns true if plugin is valid
   */
  private validateVisualizerPlugin(plugin: any): plugin is IVisualizationPlugin {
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

    // Check required properties for visualizer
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
   * Validate previewer plugin structure
   * @param plugin Plugin to validate
   * @returns true if plugin is valid
   */
  private validatePreviewerPlugin(plugin: any): plugin is IPreviewPlugin {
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

    // Check required properties for previewer
    if (!plugin.parser) {
      return false;
    }

    if (!plugin.runtime) {
      return false;
    }

    if (typeof plugin.canHandle !== 'function') {
      return false;
    }

    return true;
  }

  /**
   * Validate plugin structure (legacy method for backward compatibility)
   * @deprecated Use validateVisualizerPlugin or validatePreviewerPlugin instead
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
   * Register a visualizer plugin
   * @param plugin The visualizer plugin to register
   */
  async registerVisualizer(plugin: IVisualizationPlugin): Promise<void> {
    try {
      // Check if plugin is enabled in settings
      if (!this.isPluginEnabled(plugin.metadata.id)) {
        this.context.logger.info(
          `Visualizer plugin ${plugin.metadata.id} is disabled in settings, skipping`
        );
        return;
      }

      // Check if plugin with same ID already exists
      if (this.visualizerPlugins.has(plugin.metadata.id)) {
        this.context.logger.warn(
          `Visualizer plugin with id '${plugin.metadata.id}' is already registered. Overwriting.`
        );
        // Dispose old plugin
        const oldPlugin = this.visualizerPlugins.get(plugin.metadata.id);
        oldPlugin?.dispose?.();
      }

      // Initialize plugin with platform context
      if (plugin.initialize) {
        await plugin.initialize(this.context);
      }

      // Store in registry
      this.visualizerPlugins.set(plugin.metadata.id, plugin);

      this.context.logger.success(
        `Registered visualizer plugin: ${plugin.metadata.name} v${plugin.metadata.version} by ${plugin.metadata.author}`
      );
    } catch (error) {
      this.context.logger.error(
        `Failed to register visualizer plugin ${plugin.metadata.id}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Register a previewer plugin
   * @param plugin The previewer plugin to register
   */
  async registerPreviewer(plugin: IPreviewPlugin): Promise<void> {
    try {
      // Check if plugin is enabled in settings
      if (!this.isPluginEnabled(plugin.metadata.id)) {
        this.context.logger.info(
          `Previewer plugin ${plugin.metadata.id} is disabled in settings, skipping`
        );
        return;
      }

      // Check if plugin with same ID already exists
      if (this.previewerPlugins.has(plugin.metadata.id)) {
        this.context.logger.warn(
          `Previewer plugin with id '${plugin.metadata.id}' is already registered. Overwriting.`
        );
        // Dispose old plugin
        const oldPlugin = this.previewerPlugins.get(plugin.metadata.id);
        oldPlugin?.dispose?.();
      }

      // Initialize plugin with platform context
      if (plugin.initialize) {
        await plugin.initialize(this.context);
      }

      // Store in registry
      this.previewerPlugins.set(plugin.metadata.id, plugin);

      this.context.logger.success(
        `Registered previewer plugin: ${plugin.metadata.name} v${plugin.metadata.version} by ${plugin.metadata.author}`
      );
    } catch (error) {
      this.context.logger.error(
        `Failed to register previewer plugin ${plugin.metadata.id}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Register a plugin (legacy method for backward compatibility)
   * @deprecated Use registerVisualizer or registerPreviewer instead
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
   * Unregister a visualizer plugin
   */
  unregisterVisualizer(pluginId: string): void {
    const plugin = this.visualizerPlugins.get(pluginId);
    if (plugin) {
      try {
        plugin.dispose?.();
        this.visualizerPlugins.delete(pluginId);
        this.context.logger.info(`Unregistered visualizer plugin: ${pluginId}`);
      } catch (error) {
        this.context.logger.error(`Failed to unregister visualizer plugin ${pluginId}:`, error);
      }
    }
  }

  /**
   * Unregister a previewer plugin
   */
  unregisterPreviewer(pluginId: string): void {
    const plugin = this.previewerPlugins.get(pluginId);
    if (plugin) {
      try {
        plugin.dispose?.();
        this.previewerPlugins.delete(pluginId);
        this.context.logger.info(`Unregistered previewer plugin: ${pluginId}`);
      } catch (error) {
        this.context.logger.error(`Failed to unregister previewer plugin ${pluginId}:`, error);
      }
    }
  }

  /**
   * Unregister a plugin (legacy method for backward compatibility)
   * @deprecated Use unregisterVisualizer or unregisterPreviewer instead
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
   * Find the best visualizer plugin that can handle the given file
   * Returns the plugin with highest priority, or first matching if priorities are equal
   */
  findVisualizerPluginForFile(filePath: string): IVisualizationPlugin | undefined {
    const candidates = Array.from(this.visualizerPlugins.values()).filter((plugin) => {
      try {
        return plugin.canHandle(filePath);
      } catch (error) {
        this.context.logger.error(
          `Error checking if visualizer plugin ${plugin.metadata.id} can handle file:`,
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
      `Selected visualizer ${selected.metadata.id} (priority: ${selected.metadata.priority ?? 0}) for ${filePath}`
    );

    // Log info if multiple plugins match (helps debugging)
    if (candidates.length > 1) {
      this.context.logger.info(
        `Multiple visualizer plugins can handle ${filePath}: ${candidates
          .map((c) => `${c.metadata.id} (priority: ${c.metadata.priority ?? 0})`)
          .join(', ')} - selected highest priority`
      );
    }

    return selected;
  }

  /**
   * Find the best previewer plugin that can handle the given file
   * Returns the plugin with highest priority, or first matching if priorities are equal
   */
  findPreviewerPluginForFile(filePath: string): IPreviewPlugin | undefined {
    const candidates = Array.from(this.previewerPlugins.values()).filter((plugin) => {
      try {
        return plugin.canHandle(filePath);
      } catch (error) {
        this.context.logger.error(
          `Error checking if previewer plugin ${plugin.metadata.id} can handle file:`,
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
      `Selected previewer ${selected.metadata.id} (priority: ${selected.metadata.priority ?? 0}) for ${filePath}`
    );

    // Log info if multiple plugins match (helps debugging)
    if (candidates.length > 1) {
      this.context.logger.info(
        `Multiple previewer plugins can handle ${filePath}: ${candidates
          .map((c) => `${c.metadata.id} (priority: ${c.metadata.priority ?? 0})`)
          .join(', ')} - selected highest priority`
      );
    }

    return selected;
  }

  /**
   * Find the best plugin that can handle the given file (legacy method for backward compatibility)
   * @deprecated Use findVisualizerPluginForFile or findPreviewerPluginForFile instead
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
   * Get visualizer plugin by ID
   */
  getVisualizerPlugin(pluginId: string): IVisualizationPlugin | undefined {
    return this.visualizerPlugins.get(pluginId);
  }

  /**
   * Get previewer plugin by ID
   */
  getPreviewerPlugin(pluginId: string): IPreviewPlugin | undefined {
    return this.previewerPlugins.get(pluginId);
  }

  /**
   * Get plugin by ID (legacy method for backward compatibility)
   * @deprecated Use getVisualizerPlugin or getPreviewerPlugin instead
   */
  getPlugin(pluginId: string): IMetadataVisualizer | undefined {
    return this.plugins.get(pluginId);
  }

  /**
   * Get all registered visualizer plugins
   */
  getAllVisualizerPlugins(): IVisualizationPlugin[] {
    return Array.from(this.visualizerPlugins.values());
  }

  /**
   * Get all registered previewer plugins
   */
  getAllPreviewerPlugins(): IPreviewPlugin[] {
    return Array.from(this.previewerPlugins.values());
  }

  /**
   * Get all registered plugins (legacy method for backward compatibility)
   * @deprecated Use getAllVisualizerPlugins and getAllPreviewerPlugins instead
   */
  getAllPlugins(): IMetadataVisualizer[] {
    return Array.from(this.plugins.values());
  }

  /**
   * Get visualizer plugins by tag
   */
  getVisualizerPluginsByTag(tag: string): IVisualizationPlugin[] {
    return Array.from(this.visualizerPlugins.values()).filter((plugin) =>
      plugin.metadata.tags?.includes(tag)
    );
  }

  /**
   * Get previewer plugins by tag
   */
  getPreviewerPluginsByTag(tag: string): IPreviewPlugin[] {
    return Array.from(this.previewerPlugins.values()).filter((plugin) =>
      plugin.metadata.tags?.includes(tag)
    );
  }

  /**
   * Get plugins by tag (legacy method for backward compatibility)
   * @deprecated Use getVisualizerPluginsByTag or getPreviewerPluginsByTag instead
   */
  getPluginsByTag(tag: string): IMetadataVisualizer[] {
    return Array.from(this.plugins.values()).filter((plugin) =>
      plugin.metadata.tags?.includes(tag)
    );
  }

  /**
   * Check if any visualizer plugin can handle the file
   */
  isSupportedFileForVisualization(filePath: string): boolean {
    return this.findVisualizerPluginForFile(filePath) !== undefined;
  }

  /**
   * Check if any previewer plugin can handle the file
   */
  isSupportedFileForPreview(filePath: string): boolean {
    return this.findPreviewerPluginForFile(filePath) !== undefined;
  }

  /**
   * Check if any plugin can handle the file (legacy method for backward compatibility)
   * @deprecated Use isSupportedFileForVisualization or isSupportedFileForPreview instead
   */
  isSupportedFile(filePath: string): boolean {
    return this.findPluginForFile(filePath) !== undefined;
  }

  /**
   * Get list of all supported file patterns (visualizers and previewers)
   */
  getSupportedFilePatterns(): string[] {
    const patterns = new Set<string>();

    // Collect from visualizer plugins
    this.visualizerPlugins.forEach((plugin) => {
      plugin.metadata.filePatterns.forEach((pattern) => patterns.add(pattern));
    });

    // Collect from previewer plugins
    this.previewerPlugins.forEach((plugin) => {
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
      totalPlugins: this.visualizerPlugins.size + this.previewerPlugins.size,
      visualizerPlugins: this.visualizerPlugins.size,
      previewerPlugins: this.previewerPlugins.size,
      pluginsByAuthor: new Map<string, number>(),
      supportedPatterns: this.getSupportedFilePatterns().length,
    };

    // Collect from visualizer plugins
    this.visualizerPlugins.forEach((plugin) => {
      const author = plugin.metadata.author;
      stats.pluginsByAuthor.set(author, (stats.pluginsByAuthor.get(author) || 0) + 1);
    });

    // Collect from previewer plugins
    this.previewerPlugins.forEach((plugin) => {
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

    // Reload visualizer plugins
    const visualizerIds = Array.from(this.visualizerPlugins.keys());
    const visualizers = Array.from(this.visualizerPlugins.values());

    visualizerIds.forEach((id) => this.unregisterVisualizer(id));

    for (const plugin of visualizers) {
      try {
        await this.registerVisualizer(plugin);
      } catch (error) {
        this.context.logger.error(
          `Failed to reload visualizer plugin ${plugin.metadata.id}:`,
          error
        );
      }
    }

    // Reload previewer plugins
    const previewerIds = Array.from(this.previewerPlugins.keys());
    const previewers = Array.from(this.previewerPlugins.values());

    previewerIds.forEach((id) => this.unregisterPreviewer(id));

    for (const plugin of previewers) {
      try {
        await this.registerPreviewer(plugin);
      } catch (error) {
        this.context.logger.error(
          `Failed to reload previewer plugin ${plugin.metadata.id}:`,
          error
        );
      }
    }

    this.context.logger.success(
      `Reloaded ${this.visualizerPlugins.size} visualizer(s) and ${this.previewerPlugins.size} previewer(s)`
    );
  }

  /**
   * Dispose all plugins
   */
  dispose(): void {
    this.context.logger.info('Disposing all plugins...');

    // Dispose visualizer plugins
    this.visualizerPlugins.forEach((plugin, id) => {
      try {
        plugin.dispose?.();
      } catch (error) {
        this.context.logger.error(`Error disposing visualizer plugin ${id}:`, error);
      }
    });
    this.visualizerPlugins.clear();

    // Dispose previewer plugins
    this.previewerPlugins.forEach((plugin, id) => {
      try {
        plugin.dispose?.();
      } catch (error) {
        this.context.logger.error(`Error disposing previewer plugin ${id}:`, error);
      }
    });
    this.previewerPlugins.clear();

    // Dispose legacy plugins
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
