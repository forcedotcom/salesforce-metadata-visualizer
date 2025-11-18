/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import * as path from 'path';
import { PluginManager, IVisualizationPlugin } from 'salesforce-metadata-visualizer-core';
import { VisualizerTreeItem, TreeItemType } from './VisualizerTreeItem';

/**
 * Tree data provider for Visualizer Explorer
 * Shows visualizable files grouped by metadata type
 *
 * Structure:
 * - Root level: Metadata type folders (Object, Flow, Flexipage, PermissionSet)
 * - Second level: Files of that type
 *
 * Performance optimizations:
 * - Caching: Results cached until files change
 * - Debouncing: File watcher events debounced
 * - Grouped search: Searches by metadata type for efficiency
 */
export class VisualizerTreeProvider implements vscode.TreeDataProvider<VisualizerTreeItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<VisualizerTreeItem | undefined | null | void> =
    new vscode.EventEmitter<VisualizerTreeItem | undefined | null | void>();
  readonly onDidChangeTreeData: vscode.Event<VisualizerTreeItem | undefined | null | void> =
    this._onDidChangeTreeData.event;

  private pluginManager: PluginManager;
  private fileWatcher: vscode.FileSystemWatcher | undefined;

  // Cache: Stores files grouped by metadata type
  private cachedFilesByType: Map<string, VisualizerTreeItem[]> | null = null;

  // Prevent concurrent cache builds
  private cacheBuildPromise: Promise<Map<string, VisualizerTreeItem[]>> | null = null;

  // Debounce file watcher
  private refreshTimeout: NodeJS.Timeout | undefined;
  private readonly DEBOUNCE_MS = 300;

  constructor(pluginManager: PluginManager) {
    this.pluginManager = pluginManager;
    this.setupFileWatcher();
  }

  /**
   * Refresh the tree view (debounced)
   */
  refresh(): void {
    // Clear cache to force refresh
    this.cachedFilesByType = null;
    this.cacheBuildPromise = null;

    // Debounce: Clear existing timeout
    if (this.refreshTimeout) {
      clearTimeout(this.refreshTimeout);
    }

    // Set new timeout
    this.refreshTimeout = setTimeout(() => {
      this._onDidChangeTreeData.fire();
    }, this.DEBOUNCE_MS);
  }

  /**
   * Get tree item
   */
  getTreeItem(element: VisualizerTreeItem): vscode.TreeItem {
    return element;
  }

  /**
   * Get children (metadata type folders or files within a folder)
   */
  async getChildren(element?: VisualizerTreeItem): Promise<VisualizerTreeItem[]> {
    if (element && element.type === TreeItemType.FOLDER) {
      // Return files for this metadata type
      return this.getFilesForMetadataType(element.metadataType!);
    }

    if (element && element.type === TreeItemType.FILE) {
      // Files don't have children
      return [];
    }

    // Root level: Return metadata type folders
    return this.getMetadataTypeFolders();
  }

  /**
   * Get metadata type folders (root level)
   */
  private async getMetadataTypeFolders(): Promise<VisualizerTreeItem[]> {
    // Build cache if needed
    await this.ensureCacheBuilt();

    if (!this.cachedFilesByType) {
      return [];
    }

    // Create folder items for each metadata type that has files
    const folders: VisualizerTreeItem[] = [];

    for (const [metadataType, files] of this.cachedFilesByType.entries()) {
      if (files.length > 0) {
        folders.push(
          new VisualizerTreeItem(
            TreeItemType.FOLDER,
            metadataType,
            metadataType,
            undefined,
            vscode.TreeItemCollapsibleState.Collapsed
          )
        );
      }
    }

    // Sort folders alphabetically
    return folders.sort((a, b) => a.labelText.localeCompare(b.labelText));
  }

  /**
   * Get files for a specific metadata type
   */
  private async getFilesForMetadataType(metadataType: string): Promise<VisualizerTreeItem[]> {
    // Build cache if needed
    await this.ensureCacheBuilt();

    if (!this.cachedFilesByType) {
      return [];
    }

    return this.cachedFilesByType.get(metadataType) || [];
  }

  /**
   * Ensure cache is built
   */
  private async ensureCacheBuilt(): Promise<void> {
    // Return cached results if available
    if (this.cachedFilesByType !== null) {
      return;
    }

    // If cache is being built, wait for it
    if (this.cacheBuildPromise !== null) {
      await this.cacheBuildPromise;
      return;
    }

    // Build cache
    this.cacheBuildPromise = this.buildCache().catch((error) => {
      this.cacheBuildPromise = null;
      console.error('Error building cache:', error);
      return new Map();
    });

    await this.cacheBuildPromise;
  }

  /**
   * Build cache - search workspace and group files by metadata type
   */
  private async buildCache(): Promise<Map<string, VisualizerTreeItem[]>> {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
      this.cachedFilesByType = new Map();
      this.cacheBuildPromise = null;
      return this.cachedFilesByType;
    }

    // Get all visualizer plugins
    const visualizerPlugins = this.pluginManager.getAllVisualizerPlugins();

    if (visualizerPlugins.length === 0) {
      this.cachedFilesByType = new Map();
      this.cacheBuildPromise = null;
      return this.cachedFilesByType;
    }

    // Build extension -> plugins map for fast lookup
    const extensionToPlugins = new Map<string, IVisualizationPlugin[]>();
    const pluginToMetadataType = new Map<string, string>();

    for (const plugin of visualizerPlugins) {
      // Map plugin ID to metadata type name
      const metadataType = this.getMetadataTypeName(plugin.metadata.id);
      pluginToMetadataType.set(plugin.metadata.id, metadataType);

      for (const pattern of plugin.metadata.filePatterns || []) {
        // Extract extension from pattern
        const ext = this.extractExtension(pattern);
        if (ext) {
          if (!extensionToPlugins.has(ext)) {
            extensionToPlugins.set(ext, []);
          }
          extensionToPlugins.get(ext)!.push(plugin);
        }
      }
    }

    // Collect all unique patterns
    const allPatterns = new Set<string>();
    for (const plugin of visualizerPlugins) {
      for (const pattern of plugin.metadata.filePatterns || []) {
        allPatterns.add(pattern);
      }
    }

    // Combine patterns for search
    const combinedPattern = this.combinePatterns(Array.from(allPatterns));
    const excludePattern = '**/{node_modules,dist,build,.git,.sfdx}/**';

    // Search all folders and group by metadata type
    const filesByType = new Map<string, VisualizerTreeItem[]>();

    const searchPromises = workspaceFolders.map(async (folder) => {
      try {
        const files = await vscode.workspace.findFiles(
          new vscode.RelativePattern(folder, combinedPattern),
          excludePattern,
          5000
        );

        for (const file of files) {
          const fileExt = path.extname(file.fsPath);
          const candidatePlugins = extensionToPlugins.get(fileExt) || visualizerPlugins;

          for (const plugin of candidatePlugins) {
            if (plugin.canHandle(file.fsPath)) {
              const metadataType = pluginToMetadataType.get(plugin.metadata.id) || 'Unknown';

              // Create tree item for file
              const treeItem = new VisualizerTreeItem(
                TreeItemType.FILE,
                path.basename(file.fsPath),
                metadataType,
                file,
                vscode.TreeItemCollapsibleState.None
              );

              // Add to metadata type group
              if (!filesByType.has(metadataType)) {
                filesByType.set(metadataType, []);
              }
              filesByType.get(metadataType)!.push(treeItem);
              break;
            }
          }
        }
      } catch (error) {
        console.error(`Error finding files in ${folder.uri.fsPath}:`, error);
      }
    });

    await Promise.all(searchPromises);

    // Sort files within each metadata type
    for (const files of filesByType.values()) {
      files.sort((a, b) => a.labelText.localeCompare(b.labelText));
    }

    // Cache results
    this.cachedFilesByType = filesByType;
    this.cacheBuildPromise = null;

    return filesByType;
  }

  /**
   * Extract file extension from pattern
   */
  private extractExtension(pattern: string): string | null {
    // Handle patterns like '*.object-meta.xml' or '.object-meta.xml'
    if (pattern.includes('-meta.xml')) {
      return pattern; // Return full pattern for -meta.xml files
    }

    // Handle simple extensions
    if (pattern.startsWith('.')) {
      return pattern;
    }

    const parts = pattern.split('.');
    if (parts.length >= 2) {
      return '.' + parts.slice(1).join('.');
    }

    return null;
  }

  /**
   * Combine file patterns into optimized glob pattern
   */
  private combinePatterns(patterns: string[]): string {
    // For Salesforce metadata, patterns are like '.object-meta.xml' or '*.object-meta.xml'
    // We'll combine them with braces: '**/*.{object,flow,flexipage}-meta.xml'

    const metaXmlPatterns = patterns.filter((p) => p.includes('-meta.xml'));

    if (metaXmlPatterns.length > 0) {
      // Extract metadata types: ['.object-meta.xml', '.flow-meta.xml'] → ['object', 'flow']
      const types = metaXmlPatterns
        .map((p) => {
          // Remove leading '.' or '*.' and trailing '-meta.xml'
          const type = p.replace(/^[*.]+/, '').replace('-meta.xml', '');
          return type;
        })
        .filter((t) => t.length > 0);

      if (types.length > 0) {
        return `**/*.{${types.join(',')}}-meta.xml`;
      }
    }

    // Fallback: combine all patterns
    if (patterns.length === 1) {
      const pattern = patterns[0].startsWith('.') ? `**/*${patterns[0]}` : `**/${patterns[0]}`;
      return pattern;
    }

    return `**/*.{${patterns.join(',')}}`;
  }

  /**
   * Get metadata type name from plugin ID
   */
  private getMetadataTypeName(pluginId: string): string {
    // Extract metadata type from plugin ID
    // 'salesforce.object' → 'Object'
    // 'salesforce.flow' → 'Flow'
    const parts = pluginId.split('.');
    if (parts.length >= 2) {
      const type = parts[parts.length - 1];
      return type.charAt(0).toUpperCase() + type.slice(1);
    }
    return 'Unknown';
  }

  /**
   * Setup file watcher to refresh when files change
   */
  private setupFileWatcher(): void {
    // Get all file patterns from visualizer plugins
    const allPatterns: string[] = [];
    const visualizerPlugins = this.pluginManager.getAllVisualizerPlugins();

    for (const plugin of visualizerPlugins) {
      const patterns = plugin.metadata.filePatterns || [];
      for (const pattern of patterns) {
        allPatterns.push(pattern.startsWith('*') ? `**/${pattern}` : pattern);
      }
    }

    if (allPatterns.length === 0) {
      allPatterns.push('**/*-meta.xml'); // Default to all meta.xml files
    }

    // Combine patterns for watching
    const watchPattern = this.combinePatterns(allPatterns);

    this.fileWatcher = vscode.workspace.createFileSystemWatcher(watchPattern);

    // Debounced refresh on create/delete
    this.fileWatcher.onDidCreate(() => {
      this.cachedFilesByType = null;
      this.refresh();
    });

    this.fileWatcher.onDidDelete(() => {
      this.cachedFilesByType = null;
      this.refresh();
    });

    this.fileWatcher.onDidChange(() => {
      // Don't refresh on content changes
    });
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    if (this.refreshTimeout) {
      clearTimeout(this.refreshTimeout);
    }
    this.fileWatcher?.dispose();
    this._onDidChangeTreeData.dispose();
  }
}
