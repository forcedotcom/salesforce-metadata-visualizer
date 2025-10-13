import * as vscode from 'vscode';
import { IMetadataVisualizer } from '../sdk/contracts/IMetadataVisualizer';
import { Logger } from '../sdk/utils/logger';

/**
 * Manages plugin lifecycle and registry
 * Responsible for loading, initializing, and managing visualizer plugins
 */
export class PluginManager {
  private plugins: Map<string, IMetadataVisualizer> = new Map();
  private workspacePluginIds: Set<string> = new Set(); // Track workspace plugins for override priority
  private context: vscode.ExtensionContext;
  private logger: Logger;

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
    this.logger = new Logger('PluginManager');
  }

  /**
   * Register a plugin
   * @param plugin The visualizer plugin to register
   * @param source Whether this plugin is bundled ('extension') or user-installed ('workspace')
   */
  async register(plugin: IMetadataVisualizer, source?: 'extension' | 'workspace'): Promise<void> {
    try {
      // Check if plugin is enabled in settings
      if (!this.isPluginEnabled(plugin.metadata.id)) {
        this.logger.info(`Plugin ${plugin.metadata.id} is disabled in settings, skipping`);
        return;
      }

      // Check if plugin with same ID already exists
      if (this.plugins.has(plugin.metadata.id)) {
        this.logger.warn(`Plugin with id '${plugin.metadata.id}' is already registered. Overwriting.`);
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
      
      // Track workspace plugins for override priority
      if (source === 'workspace') {
        this.workspacePluginIds.add(plugin.metadata.id);
        this.logger.debug(`Marked ${plugin.metadata.id} as workspace plugin (override priority)`);
      }

      this.logger.success(
        `Registered plugin: ${plugin.metadata.name} v${plugin.metadata.version} by ${plugin.metadata.author}${source ? ` [${source}]` : ''}`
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
        this.workspacePluginIds.delete(pluginId); // Clean up workspace tracking
        this.logger.info(`Unregistered plugin: ${pluginId}`);
      } catch (error) {
        this.logger.error(`Failed to unregister plugin ${pluginId}:`, error);
      }
    }
  }

  /**
   * Find the best plugin that can handle the given file
   * Selection strategy:
   * 1. Prefer workspace plugins over extension plugins (when enableCustomVisualizers=true)
   * 2. Within each group, use registration order (first registered wins)
   */
  findPluginForFile(filePath: string): IMetadataVisualizer | undefined {
    const candidates = Array.from(this.plugins.values())
      .filter(plugin => {
        try {
          return plugin.canHandle(filePath);
        } catch (error) {
          this.logger.error(`Error checking if plugin ${plugin.metadata.id} can handle file:`, error);
          return false;
        }
      })
      .sort((a, b) => {
        const aIsWorkspace = this.workspacePluginIds.has(a.metadata.id);
        const bIsWorkspace = this.workspacePluginIds.has(b.metadata.id);
        
        // Prefer workspace plugins over extension plugins
        if (aIsWorkspace && !bIsWorkspace) return -1; // a wins (workspace > extension)
        if (!aIsWorkspace && bIsWorkspace) return 1;  // b wins (workspace > extension)
        
        // Within same source group, maintain registration order (stable sort)
        return 0;
      });

    if (candidates.length > 0) {
      const selected = candidates[0];
      const source = this.workspacePluginIds.has(selected.metadata.id) ? 'workspace' : 'extension';
      this.logger.debug(`Selected ${selected.metadata.id} [${source}] for ${filePath}`);
      
      // Log warning if multiple workspace plugins match (helps debugging)
      const workspaceCandidates = candidates.filter(c => this.workspacePluginIds.has(c.metadata.id));
      if (workspaceCandidates.length > 1) {
        this.logger.warn(
          `Multiple workspace plugins can handle ${filePath}: ${workspaceCandidates.map(c => c.metadata.id).join(', ')} - using first registered`
        );
      }
      
      return selected;
    }
    
    return undefined;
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
    return Array.from(this.plugins.values())
      .filter(plugin => plugin.metadata.tags?.includes(tag));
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
    this.plugins.forEach(plugin => {
      plugin.metadata.filePatterns.forEach(pattern => patterns.add(pattern));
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
      supportedPatterns: this.getSupportedFilePatterns().length
    };

    this.plugins.forEach(plugin => {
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
    pluginIds.forEach(id => this.unregister(id));
    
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

