import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { Logger } from '../sdk/utils/logger';

declare const __non_webpack_require__: NodeRequire;


export interface DiscoveredPlugin {
  name: string;
  version: string;
  packagePath: string;
  mainEntry: string;
  source: 'extension' | 'workspace';
}

/**
 * Service for discovering visualizer plugins via keyword-based auto-discovery
 */
export class PluginDiscovery {
  private logger: Logger;
  private readonly PLUGIN_KEYWORD = 'salesforce-metadata-visualizer-plugin';

  constructor() {
    this.logger = new Logger('PluginDiscovery');
  }

  /**
   * Get the enableCustomVisualizers setting value.
   * Checks Einstein GPT setting first, then falls back to standalone setting.
   */
  private getEnableCustomVisualizersSetting(): boolean {
    // Pass null to indicate "any resource" and avoid the warning
    const config = vscode.workspace.getConfiguration(undefined, null);
    
    // Try GPT setting first (if running in Einstein GPT context)
    const gptSetting = config.get<boolean>(
      'salesforcedx-einstein-gpt.metadata-visualizer.enableCustomVisualizers'
    );
    if (gptSetting !== undefined) {
      this.logger.debug(`Using Einstein GPT setting: ${gptSetting}`);
      return gptSetting;
    }
    
    // Fallback to standalone setting
    const standaloneSetting = config.get<boolean>(
      'salesforce-metadata-visualizer.enableCustomVisualizers',
      false // default
    );
    this.logger.debug(`Using standalone setting: ${standaloneSetting}`);
    return standaloneSetting;
  }

  /**
   * Discover and load all visualizer plugins
   */
  async discoverAll(extensionContext: vscode.ExtensionContext): Promise<DiscoveredPlugin[]> {
    this.logger.info('🔍 Starting plugin discovery...');
    
    const enableCustomVisualizers = this.getEnableCustomVisualizersSetting();
    this.logger.info(`Setting enableCustomVisualizers: ${enableCustomVisualizers}`);
    
    const extensionPlugins: DiscoveredPlugin[] = [];
    const workspacePlugins: DiscoveredPlugin[] = [];
    
    // 1. Scan extension's own node_modules (bundled OOTB visualizers)
    this.logger.info('Scanning extension node_modules...');
    const extensionNodeModules = path.join(extensionContext.extensionPath, 'node_modules');
    if (fs.existsSync(extensionNodeModules)) {
      extensionPlugins.push(...await this.scanDirectory(extensionNodeModules, 'extension'));
      this.logger.info(`Found ${extensionPlugins.length} bundled plugin(s) in extension node_modules`);
      
      // Also scan framework's nested node_modules (for bundled Einstein GPT scenario)
      const frameworkNodeModules = path.join(extensionNodeModules, 'salesforce-metadata-visualizer', 'node_modules');
      if (fs.existsSync(frameworkNodeModules)) {
        this.logger.info('Scanning framework nested node_modules...');
        const frameworkPlugins = await this.scanDirectory(frameworkNodeModules, 'extension');
        extensionPlugins.push(...frameworkPlugins);
        this.logger.info(`Found ${frameworkPlugins.length} bundled plugin(s) in framework node_modules`);
      }
    }
    
    // 2. Scan workspace node_modules (customer-installed)
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (workspaceFolders && workspaceFolders.length > 0) {
      this.logger.info('Scanning workspace node_modules...');
      const workspaceNodeModules = path.join(workspaceFolders[0].uri.fsPath, 'node_modules');
      if (fs.existsSync(workspaceNodeModules)) {
        workspacePlugins.push(...await this.scanDirectory(workspaceNodeModules, 'workspace'));
        this.logger.info(`Found ${workspacePlugins.length} workspace plugin(s)`);
      }
    }
    
    // 3. Apply priority strategy based on setting
    const finalPlugins = this.applyPriorityStrategy(
      extensionPlugins,
      workspacePlugins,
      enableCustomVisualizers
    );
    
    this.logger.success(`✅ Discovery complete: ${finalPlugins.length} plugin(s) to load`);
    return finalPlugins;
  }

  /**
   * Scan a directory for plugin packages
   */
  private async scanDirectory(nodeModulesPath: string, source: 'extension' | 'workspace'): Promise<DiscoveredPlugin[]> {
    const discovered: DiscoveredPlugin[] = [];
    
    try {
      const entries = fs.readdirSync(nodeModulesPath, { withFileTypes: true });
      
      for (const entry of entries) {
        // Handle both directories and symlinks (from npm link)
        if (entry.isDirectory() || entry.isSymbolicLink()) {
          // Handle scoped packages (@org/package)
          if (entry.name.startsWith('@')) {
            const scopePath = path.join(nodeModulesPath, entry.name);
            const scopedEntries = fs.readdirSync(scopePath, { withFileTypes: true });
            
            for (const scopedEntry of scopedEntries) {
              if (scopedEntry.isDirectory() || scopedEntry.isSymbolicLink()) {
                const packagePath = path.join(scopePath, scopedEntry.name);
                const plugin = await this.tryLoadPluginInfo(packagePath, source);
                if (plugin) {
                  discovered.push(plugin);
                }
              }
            }
          } else {
            // Handle regular packages
            const packagePath = path.join(nodeModulesPath, entry.name);
            const plugin = await this.tryLoadPluginInfo(packagePath, source);
            if (plugin) {
              discovered.push(plugin);
            }
          }
        }
      }
    } catch (error) {
      this.logger.warn(`Failed to scan directory ${nodeModulesPath}:`, error);
    }
    
    return discovered;
  }

  /**
   * Try to load plugin information from a package directory
   */
  private async tryLoadPluginInfo(packagePath: string, source: 'extension' | 'workspace'): Promise<DiscoveredPlugin | null> {
    try {
      const packageJsonPath = path.join(packagePath, 'package.json');
      
      if (!fs.existsSync(packageJsonPath)) {
        return null;
      }
      
      const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
      
      // Check if package has the required keyword
      const keywords = packageJson.keywords || [];
      if (!keywords.includes(this.PLUGIN_KEYWORD)) {
        return null;
      }
      
      // Validate package has main entry point
      const mainEntry = packageJson.main;
      if (!mainEntry) {
        this.logger.warn(`Package ${packageJson.name} has keyword but no main entry point`);
        return null;
      }
      
      const mainPath = path.join(packagePath, mainEntry);
      if (!fs.existsSync(mainPath)) {
        this.logger.warn(`Package ${packageJson.name} main entry ${mainEntry} not found`);
        return null;
      }
      
      // Validate peerDependencies
      const peerDeps = packageJson.peerDependencies || {};
      const frameworkPeerDep = peerDeps['salesforce-metadata-visualizer'];
      
      if (!frameworkPeerDep) {
        this.logger.warn(
          `Package ${packageJson.name} has keyword but missing peerDependency on salesforce-metadata-visualizer`
        );
      }
      
      this.logger.debug(`✓ Discovered: ${packageJson.name}@${packageJson.version} (${source})`);
      
      return {
        name: packageJson.name,
        version: packageJson.version,
        packagePath,
        mainEntry: mainPath,
        source
      };
    } catch (error) {
      // Silently skip packages that can't be read
      return null;
    }
  }

  /**
   * Apply priority strategy to resolve conflicts between extension and workspace plugins
   */
  private applyPriorityStrategy(
    extensionPlugins: DiscoveredPlugin[],
    workspacePlugins: DiscoveredPlugin[],
    enableCustomVisualizers: boolean
  ): DiscoveredPlugin[] {
    const pluginsMap = new Map<string, DiscoveredPlugin>();
    
    if (enableCustomVisualizers) {
      // Strategy: Workspace can override bundled
      this.logger.info('Custom visualizers ENABLED - workspace can override bundled');
      
      // Load bundled first
      for (const plugin of extensionPlugins) {
        pluginsMap.set(plugin.name, plugin);
      }
      
      // Workspace overrides bundled
      for (const plugin of workspacePlugins) {
        if (pluginsMap.has(plugin.name)) {
          this.logger.warn(
            `Override: Workspace plugin "${plugin.name}" overriding bundled version`,
            { bundled: pluginsMap.get(plugin.name)!.version, workspace: plugin.version }
          );
        }
        pluginsMap.set(plugin.name, plugin); // Overwrite
      }
    } else {
      // Strategy: Bundled priority (default) - Skip ALL workspace plugins
      this.logger.info('Custom visualizers DISABLED - skipping ALL workspace plugins');
      
      // Load bundled only
      for (const plugin of extensionPlugins) {
        pluginsMap.set(plugin.name, plugin);
      }
      
      // Skip all workspace plugins when setting is disabled
      if (workspacePlugins.length > 0) {
        this.logger.info(
          `Skipped ${workspacePlugins.length} workspace plugin(s): ${workspacePlugins.map(p => p.name).join(', ')}`
        );
      }
    }
    
    return Array.from(pluginsMap.values());
  }

  /**
   * Load a plugin module and extract visualizers
   */
  async loadPlugin(plugin: DiscoveredPlugin): Promise<any[]> {
    try {
      this.logger.info(`Loading plugin: ${plugin.name}@${plugin.version}`);

      const pkgJsonPath = path.join(plugin.packagePath, 'package.json');
      if (!fs.existsSync(pkgJsonPath)) return [];
      const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));

      const entry = this.resolveEntry(pkg, plugin.packagePath);
      if (!entry) return [];

      const nodeRequire = typeof __non_webpack_require__ !== 'undefined' ? __non_webpack_require__ : require;
      const pluginModule = nodeRequire(entry);
      
      // Validate exports
      if (typeof pluginModule.getAllVisualizers !== 'function') {
        this.logger.error(
          `Plugin ${plugin.name} does not export getAllVisualizers() function`
        );
        return [];
      }
      
      // Get visualizers
      const visualizers = pluginModule.getAllVisualizers();
      
      if (!Array.isArray(visualizers)) {
        this.logger.error(
          `Plugin ${plugin.name} getAllVisualizers() did not return an array`
        );
        return [];
      }
      
      this.logger.success(`✓ Loaded ${visualizers.length} visualizer(s) from ${plugin.name}`);
      return visualizers;
    } catch (error) {
      this.logger.error(`Failed to load plugin ${plugin.name}:`, error);
      return [];
    }
  }

  private resolveEntry(pkg: any, pkgPath: string): string | null {
    const tryJoin = (rel: string | undefined) => rel ? path.join(pkgPath, rel) : undefined;
    const candidates = [
      tryJoin(pkg?.sfdxEditor),
      tryJoin(pkg?.main),
    ].filter(Boolean) as string[];
    for (const c of candidates) {
      if (c && fs.existsSync(c)) return c;
    }
    for (const rel of ['dist/index.js','dist/plugin.js','lib/index.js','lib/plugin.js','index.js','plugin.js']) {
      const fp = path.join(pkgPath, rel);
      if (fs.existsSync(fp)) return fp;
    }
    return null;
  }
}

