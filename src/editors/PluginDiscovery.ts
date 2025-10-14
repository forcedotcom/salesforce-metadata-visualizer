import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { MetadataEditorPlugin } from './PluginTypes';
import { Logger } from '../sdk/utils/logger';

declare const __non_webpack_require__: NodeRequire;

export class EditorPluginDiscovery {
  private readonly NAME_PATTERN = /^sfdx-.*-editor$/;
  private readonly KEYWORD = 'sfdx-metadata-editor';
  private logger: Logger;

  constructor() {
    this.logger = new Logger('EditorPluginDiscovery');
  }

  public async discoverAll(extraPaths: string[] = [], extensionContext?: vscode.ExtensionContext): Promise<MetadataEditorPlugin[]> {
    this.logger.info('🔍 Discovering custom editor plugins...');

    const enableCustomEditors = this.getEnableCustomEditorsSetting();
    this.logger.info(`Setting enableCustomEditors: ${enableCustomEditors}`);

    const extensionPlugins: MetadataEditorPlugin[] = [];
    const workspacePlugins: MetadataEditorPlugin[] = [];

    // Scan extension's node_modules for bundled editors (if any)
    if (extensionContext) {
      const extensionNodeModules = path.join(extensionContext.extensionPath, 'node_modules');
      if (fs.existsSync(extensionNodeModules)) {
        this.logger.info('Scanning extension node_modules for editors...');
        extensionPlugins.push(...await this.scanNodeModules(extensionNodeModules));

        // Also scan nested framework node_modules like the visualizer discovery
        const frameworkNodeModules = path.join(extensionNodeModules, 'salesforce-metadata-visualizer', 'node_modules');
        if (fs.existsSync(frameworkNodeModules)) {
          this.logger.info('Scanning framework nested node_modules for editors...');
          extensionPlugins.push(...await this.scanNodeModules(frameworkNodeModules));
        }
      }
    }

    // Workspace node_modules (first workspace only for now)
    const ws = vscode.workspace.workspaceFolders?.[0];
    if (ws) {
      const nm = path.join(ws.uri.fsPath, 'node_modules');
      if (fs.existsSync(nm)) {
        this.logger.info('Scanning workspace node_modules for editors...');
        workspacePlugins.push(...await this.scanNodeModules(nm));
      }
    }

    // Additional paths (treated as workspace plugins)
    for (const p of extraPaths) {
      workspacePlugins.push(...await this.scanNodeModules(p));
    }

    const finalPlugins = this.applyPriorityStrategy(extensionPlugins, workspacePlugins, enableCustomEditors);
    this.logger.success(`✅ Editor discovery complete: ${finalPlugins.length} plugin(s)`);
    return finalPlugins;
  }

  private getEnableCustomEditorsSetting(): boolean {
    const config = vscode.workspace.getConfiguration(undefined, null);
    const setting = config.get<boolean>('salesforce-metadata-visualizer.enableCustomEditors', false);
    return !!setting;
  }

  private async scanNodeModules(nodeModulesPath: string): Promise<MetadataEditorPlugin[]> {
    const plugins: MetadataEditorPlugin[] = [];
    if (!fs.existsSync(nodeModulesPath)) {
      return plugins;
    }

    const entries = fs.readdirSync(nodeModulesPath, { withFileTypes: true });
    for (const entry of entries) {
      if (!(entry.isDirectory() || entry.isSymbolicLink())) continue;
      if (entry.name.startsWith('@')) {
        const scopePath = path.join(nodeModulesPath, entry.name);
        const scoped = fs.readdirSync(scopePath, { withFileTypes: true });
        for (const s of scoped) {
          if (s.isDirectory() || s.isSymbolicLink()) {
            const loaded = await this.tryLoad(path.join(scopePath, s.name));
            if (loaded && loaded.length) plugins.push(...loaded);
          }
        }
      } else {
        const loaded = await this.tryLoad(path.join(nodeModulesPath, entry.name));
        if (loaded && loaded.length) plugins.push(...loaded);
      }
    }
    return plugins;
  }

  private async tryLoad(pkgPath: string): Promise<MetadataEditorPlugin[] | null> {
    const pkgJsonPath = path.join(pkgPath, 'package.json');
    if (!fs.existsSync(pkgJsonPath)) return null;
    const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));

    if (!this.isEditorPackage(pkg)) return null;
    const entry = this.resolveEntry(pkg, pkgPath);
    if (!entry) return null;

    try {
      const nodeRequire = typeof __non_webpack_require__ !== 'undefined' ? __non_webpack_require__ : require;
      const mod = nodeRequire(entry);

      // Preferred multi-editor export: getAllEditors()
      if (typeof mod?.getAllEditors === 'function') {
        const editors = mod.getAllEditors();
        return this.filterValid(editors);
      }

      // Accept default/named arrays
      if (Array.isArray(mod?.default)) {
        return this.filterValid(mod.default);
      }
      if (Array.isArray(mod?.editors)) {
        return this.filterValid(mod.editors);
      }

      // Collect all export members that look like plugins
      const collected: any[] = [];
      for (const key of Object.keys(mod)) {
        const exp = mod[key];
        const candidate = typeof exp === 'function' ? new exp() : exp;
        if (this.validate(candidate)) collected.push(candidate);
      }
      if (collected.length > 0) {
        return collected as MetadataEditorPlugin[];
      }

      // Fallback single export
      const single = mod?.default ?? mod?.Plugin ?? mod?.MetadataEditorPlugin ?? mod;
      const instance = typeof single === 'function' ? new single() : single;
      if (this.validate(instance)) return [instance as MetadataEditorPlugin];
    } catch {
      // ignore load errors to keep discovery resilient
    }
    return null;
  }

  private filterValid(items: any[]): MetadataEditorPlugin[] {
    if (!Array.isArray(items)) return [];
    const out: MetadataEditorPlugin[] = [];
    for (const it of items) {
      const instance = typeof it === 'function' ? new it() : it;
      if (this.validate(instance)) out.push(instance as MetadataEditorPlugin);
    }
    return out;
  }

  private applyPriorityStrategy(
    extensionPlugins: MetadataEditorPlugin[],
    workspacePlugins: MetadataEditorPlugin[],
    enableCustomEditors: boolean
  ): MetadataEditorPlugin[] {
    const map = new Map<string, MetadataEditorPlugin>();

    if (enableCustomEditors) {
      this.logger.info('Custom editors ENABLED - workspace can override bundled');
      // load bundled first
      for (const p of extensionPlugins) {
        map.set(p.id, p);
      }
      // workspace overrides
      for (const p of workspacePlugins) {
        if (map.has(p.id)) {
          this.logger.warn(`Override: Workspace editor "${p.id}" overriding bundled version`);
        }
        map.set(p.id, p);
      }
    } else {
      this.logger.info('Custom editors DISABLED - skipping ALL workspace editors');
      for (const p of extensionPlugins) {
        map.set(p.id, p);
      }
      if (workspacePlugins.length > 0) {
        this.logger.info(`Skipped ${workspacePlugins.length} workspace editor(s)`);
      }
    }

    return Array.from(map.values());
  }

  private isEditorPackage(pkg: any): boolean {
    if (pkg?.name && this.NAME_PATTERN.test(pkg.name)) return true;
    if (Array.isArray(pkg?.keywords) && pkg.keywords.includes(this.KEYWORD)) return true;
    if (pkg?.sfdxEditor) return true;
    return false;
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

  private validate(obj: any): boolean {
    return !!(obj && typeof obj.id === 'string' && typeof obj.displayName === 'string' && (typeof obj.filePattern === 'string' || Array.isArray(obj.filePattern)) && typeof obj.viewType === 'string' && typeof obj.register === 'function');
  }
}


