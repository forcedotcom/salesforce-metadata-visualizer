/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/
import {
  IPlatformContext,
  IVisualizationPlugin,
  MetadataPluginInfo,
  type TrustedSources,
} from '@salesforce/metadata-core-sdk';
import { getAllVisualizers } from '@salesforce/metadata-plugins';
import { RegisteredPlugin } from './types.js';

export type PluginOrigin = 'bundled' | 'dynamic';
export type PluginAvailability = 'ready' | 'disabled' | 'unavailable';

export interface PluginStatus {
  id: string;
  origin: PluginOrigin;
  availability: PluginAvailability;
  payloadCapable: boolean;
  plugin?: RegisteredPlugin;
}

export interface PluginRegistryEvent {
  type: 'registered' | 'unregistered';
  pluginId: string;
}

/**
 * Manages plugin lifecycle and registry
 * Responsible for loading, initializing, and managing visualization plugins
 *
 * It is platform agnostic, works with any platform context (VS Code, Node, Browser)
 */
export class PluginManager {
  // Registry for visualization plugins
  private visualizerPlugins: Map<string, RegisteredPlugin> = new Map();
  private pluginStatuses: Map<string, PluginStatus> = new Map();
  private registryListeners = new Set<(event: PluginRegistryEvent) => void>();

  private context: IPlatformContext;

  constructor(context: IPlatformContext) {
    this.context = context;
    this.context.logger.info('PluginManager initialized');
  }

  private isPluginEnabled(metadata: MetadataPluginInfo): boolean {
    if (!metadata.payloadOnly) {
      return this.context.pluginSettings?.[metadata.id] !== false;
    }
    const configured = this.context.pluginSettings?.payloadPlugins;
    if (!Array.isArray(configured)) {
      return false;
    }
    const allowlist = configured
      .filter((value): value is string => typeof value === 'string')
      .map((value) => value.trim())
      .filter((value) => value === '*' || (value.length >= 1 && value.length <= 128));
    return allowlist.includes('*') || allowlist.includes(metadata.id);
  }

  private setStatus(status: PluginStatus): void {
    this.pluginStatuses.set(status.id, status);
  }

  private notifyRegistry(event: PluginRegistryEvent): void {
    for (const listener of this.registryListeners) {
      try {
        listener(event);
      } catch (error) {
        this.context.logger.warn('Plugin registry listener failed:', error);
      }
    }
  }

  onDidChangePluginRegistry(listener: (event: PluginRegistryEvent) => void): () => void {
    this.registryListeners.add(listener);
    return () => this.registryListeners.delete(listener);
  }

  getPluginStatus(id: string): PluginStatus | undefined {
    return this.pluginStatuses.get(id);
  }

  private normalizePluginId(value: unknown): string | undefined {
    if (typeof value !== 'string') {
      return undefined;
    }
    const id = value.trim();
    return id.length >= 1 && id.length <= 128 ? id : undefined;
  }

  private validateTrustedSources(
    value: unknown,
    fieldName: 'trustedSources' | 'payloadTrustedSources'
  ): TrustedSources | undefined {
    if (value === undefined) {
      return undefined;
    }
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new Error(`Plugin metadata validation failed: ${fieldName} must be an object.`);
    }
    const record = value as Record<string, unknown>;
    const allowedKeys = new Set(['scripts', 'styles', 'connect']);
    if (Object.keys(record).some((key) => !allowedKeys.has(key))) {
      throw new Error(`Plugin metadata validation failed: ${fieldName} has an unknown key.`);
    }
    const validated: TrustedSources = {};
    for (const key of allowedKeys) {
      const sources = record[key];
      if (sources === undefined) {
        continue;
      }
      if (!Array.isArray(sources) || !sources.every((source) => typeof source === 'string')) {
        throw new Error(
          `Plugin metadata validation failed: ${fieldName}.${key} must be a string array.`
        );
      }
      const normalized = sources.map((source) => {
        const url = new URL(source);
        if (url.protocol !== 'https:') {
          throw new Error(`Plugin metadata validation failed: ${fieldName}.${key} must use HTTPS.`);
        }
        return source;
      });
      validated[key as keyof TrustedSources] = normalized;
    }
    return validated;
  }

  /**
   * Retrieves a map of file-plugin display names to their IDs.
   * Payload-only plugins are configured exclusively through payloadPlugins and
   * therefore must not participate in the Enabled Plugins settings surface.
   *
   * @returns Map where keys are plugin display names (or names if displayName is absent) and values are plugin IDs
   */
  static getPluginDisplayNameToIdMap(): Map<string, string> {
    const pluginDisplayNameToIdMap = new Map<string, string>();

    for (const plugin of getAllVisualizers()) {
      const metadata = plugin.getMetadataPluginInfo();
      if (!metadata.payloadOnly) {
        const displayName = metadata.displayName ?? metadata.name;
        pluginDisplayNameToIdMap.set(displayName, metadata.id);
      }
    }

    return pluginDisplayNameToIdMap;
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

      // Discover the complete bundled catalog before applying configuration so
      // callers can distinguish an unknown plugin from a known disabled one.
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
        let payloadCapable = false;

        try {
          // Framework calls getMetadataPluginInfo() hook to get plugin metadata
          const pluginMetadata = plugin.getMetadataPluginInfo();

          // Framework validates metadata (internal helper)
          const validatedMetadata = this.validatePluginMetadata(pluginMetadata);

          // Create registered plugin with validated metadata
          const registeredPlugin = Object.assign(plugin, {
            metadata: validatedMetadata,
          }) as RegisteredPlugin;

          pluginId = validatedMetadata.id || 'unknown';
          payloadCapable =
            validatedMetadata.payloadOnly === true &&
            typeof registeredPlugin.parser.parseContent === 'function';
          const pluginName = validatedMetadata.name || 'unknown';

          pluginSpan.setAttribute('pluginId', pluginId);
          pluginSpan.setAttribute('pluginName', pluginName);

          // Continue with existing validation
          if (!this.validateVisualizerPlugin(registeredPlugin)) {
            logger.warn(`Invalid visualizer plugin structure: ${pluginId}`);
            errors.push({ pluginId, error: 'Invalid plugin structure' });
            pluginSpan.recordError(new Error('Invalid plugin structure'));
            this.setStatus({
              id: pluginId,
              origin: 'bundled',
              availability: 'unavailable',
              payloadCapable,
            });
            continue;
          }

          if (!this.isPluginEnabled(validatedMetadata)) {
            this.setStatus({
              id: pluginId,
              origin: 'bundled',
              availability: 'disabled',
              payloadCapable,
            });
            pluginSpan.setAttribute('skipped', 'disabled');
            continue;
          }

          if (this.visualizerPlugins.has(registeredPlugin.metadata.id)) {
            logger.warn(
              `Visualizer plugin ${registeredPlugin.metadata.id} is already registered, skipping`
            );
            pluginSpan.setAttribute('skipped', 'duplicate');
            continue;
          }

          // Time async initialize() operation separately
          if (registeredPlugin.initialize) {
            await telemetry.withSpan(
              'plugin.initialize',
              async (initSpan) => {
                initSpan.setAttribute('pluginId', pluginId);
                await registeredPlugin.initialize!(this.context);
              },
              { pluginId }
            );
          }

          this.visualizerPlugins.set(registeredPlugin.metadata.id, registeredPlugin);
          this.setStatus({
            id: pluginId,
            origin: 'bundled',
            availability: 'ready',
            payloadCapable,
            plugin: registeredPlugin,
          });
          this.notifyRegistry({ type: 'registered', pluginId });
          loadedVisualizers++;
          logger.success(
            `✅ Loaded visualizer: ${registeredPlugin.metadata.name} (${registeredPlugin.metadata.id})`
          );
        } catch (error) {
          // Try to get plugin ID from various sources for error reporting
          try {
            pluginId = this.normalizePluginId(plugin.getMetadataPluginInfo?.()?.id) ?? 'unknown';
          } catch {
            pluginId = 'unknown';
          }
          const errorMsg = error instanceof Error ? error.message : String(error);
          logger.error(`Failed to load visualizer plugin ${pluginId}: ${errorMsg}`);
          errors.push({ pluginId, error: errorMsg });

          if (pluginId !== 'unknown') {
            this.setStatus({
              id: pluginId,
              origin: 'bundled',
              availability: 'unavailable',
              payloadCapable,
            });
          }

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
   * - filePatterns is an array (non-empty, unless the plugin is payloadOnly)
   * - Each pattern in filePatterns is non-empty string
   *
   * @param metadata - Plugin metadata returned from getMetadataPluginInfo()
   * @returns Validated MetadataPluginInfo (same object, validated)
   */
  private validatePluginMetadata(metadata: MetadataPluginInfo): MetadataPluginInfo {
    // Validate id
    const normalizedId = this.normalizePluginId(metadata.id);
    if (!normalizedId) {
      throw new Error("Plugin metadata validation failed: 'id' must be 1-128 characters.");
    }

    // Validate name
    if (!metadata.name || typeof metadata.name !== 'string' || metadata.name.trim() === '') {
      throw new Error(
        `Plugin metadata validation failed: 'name' must be a non-empty string. Got: ${JSON.stringify(metadata.name)}`
      );
    }

    // Validate author
    if (!metadata.author || typeof metadata.author !== 'string' || metadata.author.trim() === '') {
      throw new Error(
        `Plugin metadata validation failed: 'author' must be a non-empty string. Got: ${JSON.stringify(metadata.author)}`
      );
    }

    // Validate filePatterns. Must always be an array, but a payloadOnly plugin
    // (reached only by id via visualizeData, never by file path) is exempt from
    // the non-empty requirement so it can ship honest `filePatterns: []`.
    if (!metadata.filePatterns || !Array.isArray(metadata.filePatterns)) {
      throw new Error(
        `Plugin metadata validation failed: 'filePatterns' must be an array. Got: ${JSON.stringify(metadata.filePatterns)}`
      );
    }
    if (!metadata.payloadOnly && metadata.filePatterns.length === 0) {
      throw new Error(
        `Plugin metadata validation failed: 'filePatterns' must be a non-empty array. Got: ${JSON.stringify(metadata.filePatterns)}`
      );
    }
    if (metadata.payloadOnly && metadata.filePatterns.length !== 0) {
      throw new Error(
        "Plugin metadata validation failed: payload-only plugins must declare 'filePatterns: []'."
      );
    }

    // Validate each pattern
    for (const pattern of metadata.filePatterns) {
      if (!pattern || typeof pattern !== 'string' || pattern.trim() === '') {
        throw new Error(
          `Plugin metadata validation failed: Each pattern in 'filePatterns' must be a non-empty string. Got: ${JSON.stringify(pattern)}`
        );
      }
    }

    return {
      ...metadata,
      id: normalizedId,
      filePatterns: [...metadata.filePatterns],
      trustedSources: this.validateTrustedSources(metadata.trustedSources, 'trustedSources'),
      payloadTrustedSources: this.validateTrustedSources(
        metadata.payloadTrustedSources,
        'payloadTrustedSources'
      ),
    };
  }

  /**
   * Validate visualizer plugin structure
   * @param plugin Plugin to validate
   * @returns true if plugin is valid
   */
  private validateVisualizerPlugin(plugin: unknown): plugin is RegisteredPlugin {
    if (!plugin || typeof plugin !== 'object') {
      return false;
    }

    // Check metadata (set by framework after calling getMetadataPluginInfo())
    const candidate = plugin as Partial<RegisteredPlugin>;
    const metadata = candidate.metadata;
    if (!metadata) {
      return false;
    }

    if (!metadata.id || typeof metadata.id !== 'string') {
      return false;
    }

    if (!metadata.name || typeof metadata.name !== 'string') {
      return false;
    }

    if (!metadata.filePatterns || !Array.isArray(metadata.filePatterns)) {
      return false;
    }
    // Non-empty is required for file-handling plugins only; a payloadOnly plugin
    // is exempt (mirrors the same exemption in validatePluginMetadata).
    if (!metadata.payloadOnly && metadata.filePatterns.length === 0) {
      return false;
    }
    if (metadata.payloadOnly && metadata.filePatterns.length !== 0) {
      return false;
    }

    // Check required properties for visualizer
    if (!candidate.parser) {
      return false;
    }

    if (metadata.payloadOnly && typeof candidate.parser.parseContent !== 'function') {
      return false;
    }

    if (typeof candidate.canHandle !== 'function') {
      return false;
    }

    return true;
  }

  /**
   * Register a visualizer plugin
   * @param plugin The visualizer plugin to register
   */
  async registerVisualizer(plugin: IVisualizationPlugin): Promise<void> {
    let pluginId: string | undefined;
    let payloadCapable = false;
    try {
      // Get metadata from plugin
      const pluginMetadata = plugin.getMetadataPluginInfo();
      const validatedMetadata = this.validatePluginMetadata(pluginMetadata);
      pluginId = validatedMetadata.id;

      // Create registered plugin
      const registeredPlugin = Object.assign(plugin, {
        metadata: validatedMetadata,
      }) as RegisteredPlugin;
      payloadCapable =
        validatedMetadata.payloadOnly === true &&
        typeof registeredPlugin.parser.parseContent === 'function';

      if (!this.validateVisualizerPlugin(registeredPlugin)) {
        this.setStatus({
          id: validatedMetadata.id,
          origin: 'dynamic',
          availability: 'unavailable',
          payloadCapable,
        });
        throw new Error(`Invalid visualizer plugin structure: ${validatedMetadata.id}`);
      }

      if (!this.isPluginEnabled(validatedMetadata)) {
        const oldPlugin = this.visualizerPlugins.get(validatedMetadata.id);
        this.disposePlugin(oldPlugin, validatedMetadata.id, 'disable');
        this.visualizerPlugins.delete(validatedMetadata.id);
        this.setStatus({
          id: validatedMetadata.id,
          origin: 'dynamic',
          availability: 'disabled',
          payloadCapable,
        });
        this.notifyRegistry({ type: 'unregistered', pluginId: validatedMetadata.id });
        this.context.logger.info(`Registered disabled visualizer: ${validatedMetadata.id}`);
        return;
      }

      const oldPlugin = this.visualizerPlugins.get(registeredPlugin.metadata.id);
      if (oldPlugin === registeredPlugin) {
        // Re-registering the same live instance is idempotent. Reinitializing and
        // then disposing it would leave a disposed object marked ready.
        this.setStatus({
          id: validatedMetadata.id,
          origin: 'dynamic',
          availability: 'ready',
          payloadCapable,
          plugin: registeredPlugin,
        });
        return;
      }

      // Check if a different plugin with the same ID already exists
      if (oldPlugin) {
        this.context.logger.warn(
          `Visualizer plugin with id '${registeredPlugin.metadata.id}' is already registered. Overwriting.`
        );
      }

      // Initialize before replacing the old instance so a failed dynamic
      // update cannot leave a previously working plugin unavailable.
      if (registeredPlugin.initialize) {
        await registeredPlugin.initialize(this.context);
      }

      this.disposePlugin(oldPlugin, registeredPlugin.metadata.id, 'replace');

      // Store in registry
      this.visualizerPlugins.set(registeredPlugin.metadata.id, registeredPlugin);
      this.setStatus({
        id: validatedMetadata.id,
        origin: 'dynamic',
        availability: 'ready',
        payloadCapable,
        plugin: registeredPlugin,
      });
      this.notifyRegistry({ type: 'registered', pluginId: validatedMetadata.id });

      this.context.logger.success(
        `Registered visualizer plugin: ${registeredPlugin.metadata.name} by ${registeredPlugin.metadata.author}`
      );
    } catch (error) {
      if (pluginId && !this.visualizerPlugins.has(pluginId)) {
        this.setStatus({
          id: pluginId,
          origin: 'dynamic',
          availability: 'unavailable',
          payloadCapable,
        });
      }
      this.context.logger.error(
        `Failed to register visualizer plugin ${pluginId ?? 'unknown'}:`,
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
    this.disposePlugin(plugin, pluginId, 'unregister');
    try {
      this.visualizerPlugins.delete(pluginId);
      this.pluginStatuses.delete(pluginId);
      this.notifyRegistry({ type: 'unregistered', pluginId });
      this.context.logger.info(`Unregistered visualizer plugin: ${pluginId}`);
    } catch (error) {
      this.context.logger.error(`Failed to unregister visualizer plugin ${pluginId}:`, error);
    }
  }

  private disposePlugin(
    plugin: RegisteredPlugin | undefined,
    pluginId: string,
    action: 'disable' | 'replace' | 'unregister'
  ): void {
    try {
      plugin?.dispose?.();
    } catch (error) {
      this.context.logger.error(`Failed to ${action} visualizer plugin ${pluginId}:`, error);
    }
  }

  /**
   * Find the best visualizer plugin that can handle the given file
   * Returns the plugin with highest priority, or first matching if priorities are equal
   */
  findVisualizerPluginForFile(filePath: string): RegisteredPlugin | undefined {
    const candidates = Array.from(this.visualizerPlugins.values()).filter((plugin) => {
      // This categorical check happens before canHandle so payload-only plugins
      // cannot participate in file routing, even if their implementation is faulty.
      if (plugin.metadata.payloadOnly) {
        return false;
      }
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
   * Get all registered visualizer plugins
   */
  getAllVisualizerPlugins(): RegisteredPlugin[] {
    return Array.from(this.visualizerPlugins.values());
  }

  /**
   * Get a registered visualizer plugin by its id.
   *
   * O(1) lookup against the internal registry (keyed by `metadata.id`). This is
   * the by-id counterpart to {@link findVisualizerPluginForFile} and backs the
   * in-memory render path (`VisualizationEngine.visualizeData`), where the host
   * already knows exactly which plugin should handle a pushed payload.
   *
   * @typeParam T - Caller-asserted parsed-data type for the plugin. The registry
   *   is untyped (`RegisteredPlugin<unknown>`), so this is an unchecked assertion
   *   the caller makes when it already knows which plugin id maps to which data
   *   shape — it lets `visualizeData<T>` return a `RegisteredPlugin<T>` without a
   *   separate cast. Defaults to `unknown`.
   * @param id - The plugin id (`metadata.id`) to look up
   * @returns The registered plugin, or `undefined` if no plugin has that id
   */
  getVisualizerPluginById<T = unknown>(id: string): RegisteredPlugin<T> | undefined {
    return this.visualizerPlugins.get(id) as RegisteredPlugin<T> | undefined;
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
      if (plugin.metadata.filePatterns) {
        plugin.metadata.filePatterns.forEach((pattern: string) => patterns.add(pattern));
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
        this.context.logger.error(
          `Failed to reload visualizer plugin ${plugin.metadata.id}:`,
          error
        );
      }
    }

    this.context.logger.success(`Reloaded ${this.visualizerPlugins.size} visualizer plugin(s)`);
  }
}
