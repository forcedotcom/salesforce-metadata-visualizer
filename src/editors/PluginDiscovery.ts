import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { MetadataEditorPlugin } from './PluginTypes';

declare const __non_webpack_require__: NodeRequire;

export class EditorPluginDiscovery {
  private readonly NAME_PATTERN = /^sfdx-.*-editor$/;
  private readonly KEYWORD = 'sfdx-metadata-editor';

  public async discoverAll(extraPaths: string[] = []): Promise<MetadataEditorPlugin[]> {
    const results: MetadataEditorPlugin[] = [];

    // Workspace node_modules (first workspace only for now)
    const ws = vscode.workspace.workspaceFolders?.[0];
    if (ws) {
      const nm = path.join(ws.uri.fsPath, 'node_modules');
      results.push(...await this.scanNodeModules(nm));
    }

    // Additional paths
    for (const p of extraPaths) {
      results.push(...await this.scanNodeModules(p));
    }

    return results;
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
            const p = await this.tryLoad(path.join(scopePath, s.name));
            if (p) plugins.push(p);
          }
        }
      } else {
        const p = await this.tryLoad(path.join(nodeModulesPath, entry.name));
        if (p) plugins.push(p);
      }
    }
    return plugins;
  }

  private async tryLoad(pkgPath: string): Promise<MetadataEditorPlugin | null> {
    const pkgJsonPath = path.join(pkgPath, 'package.json');
    if (!fs.existsSync(pkgJsonPath)) return null;
    const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));

    if (!this.isEditorPackage(pkg)) return null;
    const entry = this.resolveEntry(pkg, pkgPath);
    if (!entry) return null;

    try {
      const nodeRequire = typeof __non_webpack_require__ !== 'undefined' ? __non_webpack_require__ : require;
      const mod = nodeRequire(entry);
      const candidate = mod?.default ?? mod?.Plugin ?? mod?.MetadataEditorPlugin ?? mod;
      const instance = typeof candidate === 'function' ? new candidate() : candidate;
      if (this.validate(instance)) return instance as MetadataEditorPlugin;
    } catch {
      // ignore load errors to keep discovery resilient
    }
    return null;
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


