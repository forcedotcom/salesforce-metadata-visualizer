import * as vscode from 'vscode';
import { MetadataEditorPlugin } from './PluginTypes';

export class EditorPluginRegistry {
  private static instance: EditorPluginRegistry | undefined;
  private plugins: Map<string, MetadataEditorPlugin> = new Map();
  private providerInstances: Map<string, any> = new Map();
  private disposables: vscode.Disposable[] = [];

  private constructor() {}

  public static getInstance(): EditorPluginRegistry {
    if (!EditorPluginRegistry.instance) {
      EditorPluginRegistry.instance = new EditorPluginRegistry();
    }
    return EditorPluginRegistry.instance;
  }

  public clear(): void {
    this.plugins.clear();
    this.providerInstances.clear();
    while (this.disposables.length) {
      const d = this.disposables.pop();
      try { d?.dispose(); } catch {}
    }
  }

  public registerPlugin(plugin: MetadataEditorPlugin, context?: vscode.ExtensionContext): void {
    if (this.plugins.has(plugin.id)) {
      // Replace existing
      this.plugins.delete(plugin.id);
    }
    this.plugins.set(plugin.id, plugin);
    if (context) {
      const disp = plugin.register(context);
      if (disp) {
        this.disposables.push(disp);
      }
    }
  }

  public registerPlugins(plugins: MetadataEditorPlugin[], context?: vscode.ExtensionContext): void {
    for (const p of plugins) {
      this.registerPlugin(p, context);
    }
  }

  public getAll(): MetadataEditorPlugin[] {
    return Array.from(this.plugins.values());
  }

  public getMatchingPlugins(fileName: string): MetadataEditorPlugin[] {
    const results: MetadataEditorPlugin[] = [];
    for (const plugin of this.plugins.values()) {
      const patterns = Array.isArray(plugin.filePattern) ? plugin.filePattern : [plugin.filePattern];
      const match = patterns.some(p => this.simpleGlobMatch(fileName, p));
      if (match) {
        results.push(plugin);
      }
    }
    return results;
  }

  public getProviderInstance(pluginId: string): any | undefined {
    return this.providerInstances.get(pluginId);
  }

  public setProviderInstance(pluginId: string, provider: any): void {
    this.providerInstances.set(pluginId, provider);
  }

  private simpleGlobMatch(input: string, pattern: string): boolean {
    // Very small glob support: '*' matches any, others literal, case-insensitive
    // Convert pattern like "*-meta.xml" to a regex
    const escaped = pattern.replace(/[-/\\^$+?.()|[\]{}]/g, '\\$&');
    const regexStr = '^' + escaped.replace(/\*/g, '.*') + '$';
    try {
      const re = new RegExp(regexStr, 'i');
      return re.test(input.replace(/\\/g, '/'));
    } catch {
      return false;
    }
  }
}

export function getEditorPluginRegistry(): EditorPluginRegistry {
  return EditorPluginRegistry.getInstance();
}


