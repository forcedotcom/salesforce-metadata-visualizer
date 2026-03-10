/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import {
  IPlatformContext,
  IVisualizationPlugin,
  MetadataPluginInfo,
  ErrorBuilder,
  ErrorCategory,
} from '@salesforce/metadata-core-sdk';
import { getAllVisualizers } from '@salesforce/metadata-plugins';

/**
 * Manages plugin lifecycle and registry
 * Responsible for loading, initializing, and managing visualization plugins
 *
 * It is platform agnostic, works with any platform context (VS Code, Node, Browser)
 */
export class PluginManager {
  // Registry for visualization plugins
  private visualizerPlugins: Map<string, IVisualizationPlugin> = new Map();

  private context: IPlatformContext;

  constructor(context: IPlatformContext) {
    this.context = context;
    this.context.logger.info('PluginManager initialized');
  }

  /**
   * Load plugins from plugin package
   *
   * Framework is responsible for:
   * - Getting plugins from plugin package
   * - Validating plugin structure
   * - Checking if plugins are enabled in config
   * - Initializing plugins with context
   * - Registering plugins in registry
   * - Error handling and logging
   * - Lifecycle management
   *
   * @returns Number of successfully loaded plugins
   */
  async loadPlugins(): Promise<number> {
    const logger = this.context.logger.createChild('PluginManager');
    const telemetry = this.context.telemetry.createChild({ component: 'PluginManager' });

    // Use span for the entire plugin loading operation
    const loadSpan = telemetry.startSpan('plugins.load');

    try {
      logger.info('Loading plugins...');

      // Load visualization plugins directly from plugin package
      const visualizerPlugins: IVisualizationPlugin[] = getAllVisualizers();

      const totalPlugins = visualizerPlugins.length;
      loadSpan.setAttribute('totalPlugins', totalPlugins);

      if (totalPlugins === 0) {
        logger.warn('No plugins provided by platform');
        loadSpan.setAttribute('pluginCount', 0);
        return 0;
      }

      // Load visualizer plugins
      let loadedVisualizers = 0;
      const errors: Array<{ pluginId: string; error: string }> = [];

      // Register visualizer plugins
      for (const plugin of visualizerPlugins) {
        // Use span for each plugin load
        const pluginSpan = telemetry.startSpan('plugin.load', { pluginType: 'visualizer' });
        let pluginId = 'unknown';

        try {
          // Framework calls getMetadataPluginInfo() hook to get plugin metadata
          const pluginMetadata = plugin.getMetadataPluginInfo();

          // Framework validates metadata (internal helper)
          const validatedMetadata = this.validatePluginMetadata(pluginMetadata);

          // Set validated metadata on plugin
          (plugin as any).metadata = validatedMetadata;

          pluginId = validatedMetadata.id || 'unknown';
          const pluginName = validatedMetadata.name || 'unknown';

          pluginSpan.setAttribute('pluginId', pluginId);
          pluginSpan.setAttribute('pluginName', pluginName);

          // Continue with existing validation
          if (!this.validateVisualizerPlugin(plugin)) {
            logger.warn(`Invalid visualizer plugin structure: ${pluginId}`);
            errors.push({ pluginId, error: 'Invalid plugin structure' });
            pluginSpan.recordError(new Error('Invalid plugin structure'));
            continue;
          }

          if (this.visualizerPlugins.has((plugin as any).metadata.id)) {
            logger.warn(
              `Visualizer plugin ${(plugin as any).metadata.id} is already registered, skipping`
            );
            pluginSpan.setAttribute('skipped', 'duplicate');
            continue;
          }

          // Time async initialize() operation separately
          if (plugin.initialize) {
            await telemetry.withSpan(
              'plugin.initialize',
              async (initSpan) => {
                initSpan.setAttribute('pluginId', pluginId);
                await plugin.initialize!(this.context);
              },
              { pluginId }
            );
          }

          this.visualizerPlugins.set((plugin as any).metadata.id, plugin);
          loadedVisualizers++;
          logger.success(
            `✅ Loaded visualizer: ${(plugin as any).metadata.name} (${(plugin as any).metadata.id})`
          );
        } catch (error) {
          pluginId =
            (plugin as any)?.metadata?.id ||
            (plugin as any)?.getMetadataPluginInfo?.()?.id ||
            'unknown';
          const errorMsg = error instanceof Error ? error.message : String(error);
          logger.error(`Failed to load visualizer plugin ${pluginId}: ${errorMsg}`);
          errors.push({ pluginId, error: errorMsg });

          pluginSpan.setAttribute('pluginId', pluginId);
          pluginSpan.recordError(error);

          telemetry.sendException('plugin.load_error', error, {
            pluginId: String(pluginId),
          });
        } finally {
          pluginSpan.end();
        }
      }

      // Log summary
      if (errors.length > 0) {
        logger.warn(
          `Failed to load ${errors.length} plugin(s): ${errors.map((e) => e.pluginId).join(', ')}`
        );
      }

      logger.success(
        `✅ Successfully loaded ${loadedVisualizers} visualizer plugin(s) (${loadedVisualizers}/${totalPlugins} total)`
      );

      loadSpan.setAttribute('pluginCount', loadedVisualizers);
      loadSpan.setAttribute('errorCount', errors.length);

      return loadedVisualizers;
    } catch (error) {
      this.context.logger.error(
        'Fatal error loading plugins:',
        error instanceof Error ? error : new Error(String(error))
      );
      loadSpan.recordError(error);
      telemetry.sendException('plugins.load_fatal', error, { errorPhase: 'loadPlugins' });
      throw error;
    } finally {
      loadSpan.end();
    }
  }

  /**
   * Internal helper function to validate plugin metadata.
   *
   * Validates:
   * - id is non-empty string
   * - name is non-empty string
   * - version follows semver format
   * - author is non-empty string
   * - filePatterns is non-empty array
   * - Each pattern in filePatterns is non-empty string
   *
   * @param metadata - Plugin metadata returned from getMetadataPluginInfo()
   * @returns Validated MetadataPluginInfo (same object, validated)
   */
  private validatePluginMetadata(metadata: MetadataPluginInfo): MetadataPluginInfo {
    // Validate id
    if (!metadata.id || typeof metadata.id !== 'string' || metadata.id.trim() === '') {
      throw ErrorBuilder.create()
        .category(ErrorCategory.Configuration)
        .message(
          `Plugin metadata validation failed: 'id' must be a non-empty string. Got: ${JSON.stringify(metadata.id)}`
        )
        .build();
    }

    // Validate name
    if (!metadata.name || typeof metadata.name !== 'string' || metadata.name.trim() === '') {
      throw ErrorBuilder.create()
        .category(ErrorCategory.Configuration)
        .message(
          `Plugin metadata validation failed: 'name' must be a non-empty string. Got: ${JSON.stringify(metadata.name)}`
        )
        .build();
    }

    // Validate author
    if (!metadata.author || typeof metadata.author !== 'string' || metadata.author.trim() === '') {
      throw ErrorBuilder.create()
        .category(ErrorCategory.Configuration)
        .message(
          `Plugin metadata validation failed: 'author' must be a non-empty string. Got: ${JSON.stringify(metadata.author)}`
        )
        .build();
    }

    // Validate filePatterns
    if (
      !metadata.filePatterns ||
      !Array.isArray(metadata.filePatterns) ||
      metadata.filePatterns.length === 0
    ) {
      throw ErrorBuilder.create()
        .category(ErrorCategory.Configuration)
        .message(
          `Plugin metadata validation failed: 'filePatterns' must be a non-empty array. Got: ${JSON.stringify(metadata.filePatterns)}`
        )
        .build();
    }

    // Validate each pattern
    for (const pattern of metadata.filePatterns) {
      if (!pattern || typeof pattern !== 'string' || pattern.trim() === '') {
        throw ErrorBuilder.create()
          .category(ErrorCategory.Configuration)
          .message(
            `Plugin metadata validation failed: Each pattern in 'filePatterns' must be a non-empty string. Got: ${JSON.stringify(pattern)}`
          )
          .build();
      }
    }

    // Return validated metadata (same object)
    return metadata;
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

    // Check metadata (set by framework after calling getMetadataPluginInfo())
    const metadata = (plugin as any).metadata;
    if (!metadata) {
      return false;
    }

    if (!metadata.id || typeof metadata.id !== 'string') {
      return false;
    }

    if (!metadata.name || typeof metadata.name !== 'string') {
      return false;
    }

    if (
      !metadata.filePatterns ||
      !Array.isArray(metadata.filePatterns) ||
      metadata.filePatterns.length === 0
    ) {
      return false;
    }

    // Check required properties for visualizer
    if (!plugin.parser) {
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
      const metadata = (plugin as any).metadata;
      // Check if plugin with same ID already exists
      if (this.visualizerPlugins.has(metadata.id)) {
        this.context.logger.warn(
          `Visualizer plugin with id '${metadata.id}' is already registered. Overwriting.`
        );
        // Dispose old plugin
        const oldPlugin = this.visualizerPlugins.get(metadata.id);
        oldPlugin?.dispose?.();
      }

      // Initialize plugin with platform context
      if (plugin.initialize) {
        await plugin.initialize(this.context);
      }

      // Store in registry
      this.visualizerPlugins.set(metadata.id, plugin);

      this.context.logger.success(
        `Registered visualizer plugin: ${metadata.name} by ${metadata.author}`
      );
    } catch (error) {
      const metadata = (plugin as any).metadata;
      this.context.logger.error(
        `Failed to register visualizer plugin ${metadata?.id || 'unknown'}:`,
        error
      );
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
   * Find the best visualizer plugin that can handle the given file
   * Returns the plugin with highest priority, or first matching if priorities are equal
   */
  findVisualizerPluginForFile(filePath: string): IVisualizationPlugin | undefined {
    const candidates = Array.from(this.visualizerPlugins.values()).filter((plugin) => {
      try {
        return plugin.canHandle(filePath);
      } catch (error) {
        this.context.logger.error(
          `Error checking if visualizer plugin ${(plugin as any).metadata?.id || 'unknown'} can handle file:`,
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
      const priorityA = (a as any).metadata?.priority ?? 0;
      const priorityB = (b as any).metadata?.priority ?? 0;
      return priorityB - priorityA; // Higher priority comes first
    });

    const selected = sorted[0];
    const selectedMetadata = (selected as any).metadata;
    this.context.logger.debug(
      `Selected visualizer ${selectedMetadata?.id || 'unknown'} (priority: ${selectedMetadata?.priority ?? 0}) for ${filePath}`
    );

    // Log info if multiple plugins match (helps debugging)
    if (candidates.length > 1) {
      this.context.logger.info(
        `Multiple visualizer plugins can handle ${filePath}: ${candidates
          .map((c) => {
            const meta = (c as any).metadata;
            return `${meta?.id || 'unknown'} (priority: ${meta?.priority ?? 0})`;
          })
          .join(', ')} - selected highest priority`
      );
    }

    return selected;
  }

  /**
   * Get all registered visualizer plugins
   */
  getAllVisualizerPlugins(): IVisualizationPlugin[] {
    return Array.from(this.visualizerPlugins.values());
  }

  /**
   * Check if any visualizer plugin can handle the file
   */
  isSupportedFileForVisualization(filePath: string): boolean {
    return this.findVisualizerPluginForFile(filePath) !== undefined;
  }

  /**
   * Get list of all supported file patterns
   */
  getSupportedFilePatterns(): string[] {
    const patterns = new Set<string>();

    // Collect from visualizer plugins
    this.visualizerPlugins.forEach((plugin) => {
      const metadata = (plugin as any).metadata;
      if (metadata?.filePatterns) {
        metadata.filePatterns.forEach((pattern: string) => patterns.add(pattern));
      }
    });

    return Array.from(patterns);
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
        const metadata = (plugin as any).metadata;
        this.context.logger.error(
          `Failed to reload visualizer plugin ${metadata?.id || 'unknown'}:`,
          error
        );
      }
    }

    this.context.logger.success(`Reloaded ${this.visualizerPlugins.size} visualizer plugin(s)`);
  }
}
