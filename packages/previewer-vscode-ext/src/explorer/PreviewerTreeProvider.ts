/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import * as path from 'path';
import { PluginManager, IPreviewPlugin } from 'salesforce-metadata-visualizer-core';
import { PreviewerTreeItem } from './PreviewerTreeItem';

/**
 * Tree data provider for Previewer Explorer
 * Shows only files that have preview support
 * 
 * Performance optimizations:
 * - Caching: Results cached until files change
 * - Debouncing: File watcher events debounced
 * - Single search: Combines all patterns into one search
 * - Incremental updates: Only refreshes when needed
 */
export class PreviewerTreeProvider implements vscode.TreeDataProvider<PreviewerTreeItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<PreviewerTreeItem | undefined | null | void> =
    new vscode.EventEmitter<PreviewerTreeItem | undefined | null | void>();
  readonly onDidChangeTreeData: vscode.Event<PreviewerTreeItem | undefined | null | void> =
    this._onDidChangeTreeData.event;

  private pluginManager: PluginManager;
  private fileWatcher: vscode.FileSystemWatcher | undefined;
  
  // Performance: Cache results (100% hit rate until files change)
  // Cache is invalidated only when files are created/deleted (via file watcher)
  private cachedFiles: PreviewerTreeItem[] | null = null;
  
  // Performance: Prevent concurrent cache builds (race condition protection)
  private cacheBuildPromise: Promise<PreviewerTreeItem[]> | null = null;
  
  // Performance: Debounce file watcher
  private refreshTimeout: NodeJS.Timeout | undefined;
  private readonly DEBOUNCE_MS = 300; // 300ms debounce

  constructor(pluginManager: PluginManager) {
    this.pluginManager = pluginManager;
    this.setupFileWatcher();
  }

  /**
   * Refresh the tree view (debounced)
   */
  refresh(): void {
    // Clear cache to force refresh
    this.cachedFiles = null;
    this.cacheBuildPromise = null; // Also clear any in-progress builds
    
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
  getTreeItem(element: PreviewerTreeItem): vscode.TreeItem {
    return element;
  }

  /**
   * Get children (files that support preview)
   * 
   * Performance optimizations:
   * 1. Uses cache if available and fresh
   * 2. Combines all patterns into single search
   * 3. Limits results to prevent UI overload
   * 4. Filters duplicates efficiently
   */
  async getChildren(element?: PreviewerTreeItem): Promise<PreviewerTreeItem[]> {
    if (element) {
      // No nested structure for now
      return [];
    }

    // Performance: Return cached results (100% hit rate until files change)
    // Cache is only invalidated by file watcher, not by time
    if (this.cachedFiles !== null) {
      return this.cachedFiles;
    }

    // Performance: If cache is being built, return the same promise (prevents duplicate searches)
    if (this.cacheBuildPromise !== null) {
      return this.cacheBuildPromise;
    }

    // Get all workspace folders
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
      this.cachedFiles = [];
      return [];
    }

    // Performance: Collect all unique patterns first
    const allPatterns = new Set<string>();
    const previewerPlugins = this.pluginManager.getAllPreviewerPlugins();
    
    for (const plugin of previewerPlugins) {
      const patterns = plugin.metadata.filePatterns || [];
      for (const pattern of patterns) {
        if (pattern.startsWith('.')) {
          allPatterns.add(`**/*${pattern}`);
        } else {
          allPatterns.add(pattern);
        }
      }
    }

    if (allPatterns.size === 0) {
      this.cachedFiles = [];
      return [];
    }

    // Performance: Build cache asynchronously and store promise to prevent concurrent builds
    this.cacheBuildPromise = this.buildCache(workspaceFolders, previewerPlugins, allPatterns)
      .catch((error) => {
        // On error, clear the promise so we can retry
        this.cacheBuildPromise = null;
        console.error('Error building cache:', error);
        return []; // Return empty array on error
      });
    return this.cacheBuildPromise;
  }

  /**
   * Build cache asynchronously
   * Separated to handle concurrent calls properly
   */
  private async buildCache(
    workspaceFolders: readonly vscode.WorkspaceFolder[],
    previewerPlugins: IPreviewPlugin[],
    allPatterns: Set<string>
  ): Promise<PreviewerTreeItem[]> {
    // Performance: Build extension -> plugins map upfront (O(1) lookup)
    const extensionToPlugins = new Map<string, IPreviewPlugin[]>();
    for (const plugin of previewerPlugins) {
      for (const pattern of plugin.metadata.filePatterns || []) {
        // Extract extension from pattern: '.tsx' or '**/*.tsx' -> 'tsx'
        const ext = pattern.startsWith('.') 
          ? pattern.slice(1) 
          : pattern.split('.').pop() || '';
        if (ext) {
          const normalizedExt = `.${ext}`;
          if (!extensionToPlugins.has(normalizedExt)) {
            extensionToPlugins.set(normalizedExt, []);
          }
          extensionToPlugins.get(normalizedExt)!.push(plugin);
        }
      }
    }

    // Performance: Combine extensions into single glob pattern
    // Extract extensions: ['**/*.tsx', '**/*.jsx'] -> ['tsx', 'jsx']
    const extensions = Array.from(allPatterns)
      .filter(p => p.startsWith('**/*.'))
      .map(p => p.replace('**/*.', ''))
      .filter(ext => ext.length > 0);
    
    // Create combined pattern: '**/*.{tsx,jsx,html}'
    const combinedPattern = extensions.length > 0 
      ? `**/*.{${extensions.join(',')}}`
      : Array.from(allPatterns)[0]; // Fallback to first pattern
    
    const excludePattern = '**/{node_modules,dist,build,.git}/**'; // Exclude common dirs
    
    // Use Map to deduplicate files across folders
    const allFiles = new Map<string, PreviewerTreeItem>();
    
    // Search all folders in parallel
    const searchPromises = workspaceFolders.map(async (folder) => {
      try {
        // Single search with combined pattern (more efficient than multiple searches)
        const files = await vscode.workspace.findFiles(
          new vscode.RelativePattern(folder, combinedPattern),
          excludePattern,
          5000 // Increased limit for large projects
        );

        // Match files to plugins efficiently
        for (const file of files) {
          // Skip if already processed (deduplication)
          if (allFiles.has(file.fsPath)) {
            continue;
          }

          // Performance: O(1) lookup for plugins by extension
          const fileExt = path.extname(file.fsPath);
          const candidatePlugins = extensionToPlugins.get(fileExt) || previewerPlugins;

          // Only check plugins that could potentially handle this file
          for (const plugin of candidatePlugins) {
            if (plugin.canHandle(file.fsPath)) {
              const fileType = this.getFileType(file.fsPath, plugin.metadata.id);
              allFiles.set(file.fsPath, new PreviewerTreeItem(file, fileType));
              break; // Found plugin, no need to check others
            }
          }
        }
      } catch (error) {
        console.error(`Error finding files in ${folder.uri.fsPath}:`, error);
      }
    });

    await Promise.all(searchPromises);

    // Convert to array and sort
    const previewableFiles = Array.from(allFiles.values()).sort((a, b) => {
      const aName = path.basename(a.uri.fsPath);
      const bName = path.basename(b.uri.fsPath);
      return aName.localeCompare(bName);
    });

    // Performance: Cache results (100% hit rate until files change)
    this.cachedFiles = previewableFiles;
    this.cacheBuildPromise = null; // Clear build promise

    return previewableFiles;
  }

  /**
   * Get file type from plugin ID
   */
  private getFileType(filePath: string, pluginId: string): string {
    if (pluginId === 'salesforce.react') {
      return 'react';
    } else if (pluginId === 'salesforce.lwc') {
      return 'lwc';
    }
    return 'unknown';
  }

  /**
   * Setup file watcher to refresh when files change
   * Dynamically builds watch patterns from all plugins
   */
  private setupFileWatcher(): void {
    // Get all file patterns from all plugins
    const allPatterns: string[] = [];
    const previewerPlugins = this.pluginManager.getAllPreviewerPlugins();
    
    for (const plugin of previewerPlugins) {
      const patterns = plugin.metadata.filePatterns || [];
      for (const pattern of patterns) {
        // Convert plugin pattern to glob pattern
        if (pattern.startsWith('.')) {
          allPatterns.push(`**/*${pattern}`);
        } else {
          allPatterns.push(pattern);
        }
      }
    }

    // If no patterns found, default to common web files
    if (allPatterns.length === 0) {
      allPatterns.push('**/*.{tsx,jsx,js,html}');
    }

    // Create file watcher with dynamic patterns
    // Note: VS Code FileSystemWatcher only accepts one pattern
    // So we combine all extensions into a single glob
    const extensions = allPatterns
      .filter(p => p.startsWith('**/*.'))
      .map(p => p.replace('**/*.', ''))
      .join(',');
    
    const watchPattern = extensions ? `**/*.{${extensions}}` : allPatterns[0];
    
    this.fileWatcher = vscode.workspace.createFileSystemWatcher(watchPattern);

    // Performance: Debounced refresh
    this.fileWatcher.onDidCreate(() => {
      this.cachedFiles = null; // Invalidate cache
      this.refresh();
    });
    
    this.fileWatcher.onDidDelete(() => {
      this.cachedFiles = null; // Invalidate cache
      this.refresh();
    });
    
    this.fileWatcher.onDidChange(() => {
      // Don't refresh on content changes, only on create/delete
      // Content changes don't affect file list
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
