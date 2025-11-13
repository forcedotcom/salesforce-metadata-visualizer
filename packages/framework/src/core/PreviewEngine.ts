/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { IPlatformContext } from '../abstractions';
import { PluginManager } from './PluginManager';
import {
  IPreviewPlugin,
  ValidationResult,
  IComponentRuntime,
  RuntimeConfig,
  ServerInfo,
  PreviewOptions,
} from '../sdk';
import * as fs from 'fs';

/**
 * Result of preview process
 */
export interface PreviewResult<T = any> {
  /** The plugin that handled the preview */
  plugin: IPreviewPlugin<T>;
  /** Parsed component data */
  data: T;
  /** Validation result (if validation was performed) */
  validation?: ValidationResult;
  /** File path that was previewed */
  filePath: string;
  /** Generated preview URL */
  previewUrl: string;
  /** Runtime server info */
  serverInfo: ServerInfo;
}

/**
 * Main preview engine
 *
 * Orchestrates the preview process using registered plugins.
 * This is the main entry point for generating live component previews.
 *
 * Platform-agnostic - works with any platform context (VS Code, Node, Browser).
 * Platform-specific concerns (UI panels, hot reload UI) are handled by extending classes.
 *
 * @example
 * ```typescript
 * const context = createVSCodeContext({ extensionContext });
 * const pluginManager = new PluginManager(context);
 * const engine = new PreviewEngine(context, pluginManager);
 *
 * // Preview a component file
 * const result = await engine.preview('/path/to/component.js');
 * console.log(result.previewUrl); // http://localhost:3000/preview/...
 * ```
 */
export class PreviewEngine {
  protected context: IPlatformContext;
  protected pluginManager: PluginManager;
  private runtimeServers: Map<string, { runtime: IComponentRuntime; info?: ServerInfo }> =
    new Map();

  constructor(context: IPlatformContext, pluginManager: PluginManager) {
    this.context = context;
    this.pluginManager = pluginManager;
    this.context.logger.info('PreviewEngine initialized');
  }

  /**
   * Preview a component file
   *
   * Finds the appropriate plugin, parses, validates, ensures server is running,
   * and generates preview URL. Returns the result for platform-specific rendering.
   *
   * @param filePath - Path to the component file
   * @param options - Preview options (e.g., server info override)
   * @returns Preview result with parsed data, plugin info, and preview URL
   */
  async preview<T = any>(filePath: string, options?: PreviewOptions): Promise<PreviewResult<T>> {
    const logger = this.context.logger.createChild('PreviewEngine');
    logger.info(`Previewing: ${filePath}`);

    // Find previewer plugin that can handle this file
    const plugin = this.pluginManager.findPreviewerPluginForFile(filePath);

    if (!plugin) {
      logger.warn(`No previewer plugin found to handle: ${filePath}`);
      throw new Error(`No previewer plugin available for file: ${filePath}`);
    }

    logger.info(`Using plugin: ${plugin.metadata.name} (${plugin.metadata.id})`);

    try {
      // Parse the component file
      logger.debug('Parsing component...');
      const content = fs.readFileSync(filePath, 'utf-8');
      const data = await plugin.parser.parse(filePath, content);

      // Validate if validator is provided
      let validation: ValidationResult | undefined;
      if (plugin.parser.validate) {
        validation = plugin.parser.validate(data);
        if (!validation.valid) {
          logger.warn('Validation errors found:', validation.errors);
        }
        if (validation.warnings && validation.warnings.length > 0) {
          logger.debug('Validation warnings:', validation.warnings);
        }
      }

      // Ensure runtime server is running
      logger.debug('Ensuring runtime server is running...');
      const serverInfo = await this.ensureServerRunning(plugin.runtime);

      // Sync component to server before generating preview URL
      logger.debug('Syncing component to server...');
      await plugin.runtime.syncComponent(data);

      // Generate preview URL
      logger.debug('Generating preview URL...');
      const previewUrl = await plugin.runtime.generatePreviewUrl(data, {
        serverInfo,
        ...options,
      });

      logger.success('Component parsed and preview URL generated successfully');

      // Return result for platform-specific rendering
      return {
        plugin,
        data: data as T,
        validation,
        filePath,
        previewUrl,
        serverInfo,
      };
    } catch (error) {
      logger.error(`Failed to preview ${filePath}:`, error);
      throw error;
    }
  }

  /**
   * Ensure runtime server is running
   *
   * Checks if server is already running and healthy, otherwise starts it.
   * This is platform-agnostic - server management is handled by the runtime implementation.
   *
   * @param runtime - The component runtime to manage
   * @returns Server info for the running server
   */
  protected async ensureServerRunning(runtime: IComponentRuntime): Promise<ServerInfo> {
    const runtimeId = runtime.id;
    const existing = this.runtimeServers.get(runtimeId);

    // Check if server is already running and healthy
    if (existing?.info && (await runtime.checkHealth())) {
      this.context.logger.debug(`Server already running for runtime: ${runtimeId}`);
      return existing.info;
    }

    // Start server
    this.context.logger.info(`Starting server for runtime: ${runtimeId}`);
    const config: RuntimeConfig = {
      port: 0, // Auto-assign port
      autoStart: true,
    };

    const serverInfo = await runtime.startServer(config);

    // Store server info
    this.runtimeServers.set(runtimeId, {
      runtime,
      info: serverInfo,
    });

    this.context.logger.success(`Server started for ${runtimeId} on port ${serverInfo.port}`);

    return serverInfo;
  }

  /**
   * Check if a file can be previewed
   */
  canPreview(filePath: string): boolean {
    return this.pluginManager.isSupportedFileForPreview(filePath);
  }

  /**
   * Get supported file patterns for preview
   */
  getSupportedFilePatterns(): string[] {
    // Get all previewer plugins and collect their file patterns
    const plugins = this.pluginManager.getAllPreviewerPlugins();
    const patterns = new Set<string>();
    for (const plugin of plugins) {
      if (plugin.metadata.filePatterns) {
        for (const pattern of plugin.metadata.filePatterns) {
          patterns.add(pattern);
        }
      }
    }
    return Array.from(patterns);
  }

  /**
   * Stop a runtime server
   *
   * @param runtimeId - ID of the runtime to stop
   */
  async stopServer(runtimeId: string): Promise<void> {
    const runtimeInfo = this.runtimeServers.get(runtimeId);
    if (!runtimeInfo) {
      this.context.logger.debug(`No server found for runtime: ${runtimeId}`);
      return;
    }

    await runtimeInfo.runtime.stopServer();
    this.runtimeServers.delete(runtimeId);
    this.context.logger.info(`Server stopped for runtime: ${runtimeId}`);
  }

  /**
   * Get server status for a runtime
   *
   * @param runtimeId - ID of the runtime
   * @returns Server info if server is running, undefined otherwise
   */
  getServerStatus(runtimeId: string): ServerInfo | undefined {
    return this.runtimeServers.get(runtimeId)?.info;
  }

  /**
   * Get all runtime servers
   *
   * Returns all available runtimes from plugins, with their current status.
   * Useful for displaying server status to users or managing multiple servers.
   *
   * @returns Array of runtime IDs with their server info
   */
  getAllRuntimeServers(): Array<{ runtimeId: string; info?: ServerInfo }> {
    const plugins = this.pluginManager.getAllPreviewerPlugins();
    return plugins.map((plugin) => ({
      runtimeId: plugin.runtime.id,
      info: this.runtimeServers.get(plugin.runtime.id)?.info,
    }));
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    // Stop all servers
    for (const runtimeId of this.runtimeServers.keys()) {
      this.stopServer(runtimeId).catch((err) => {
        this.context.logger.error(`Error stopping server ${runtimeId}:`, err);
      });
    }
    this.runtimeServers.clear();
    this.context.logger.info('PreviewEngine disposed');
  }
}
