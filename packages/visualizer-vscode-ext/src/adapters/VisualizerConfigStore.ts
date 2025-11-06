/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { IConfigStore, ConfigScope, ConfigValue } from 'salesforce-metadata-visualizer-core';

/**
 * VS Code implementation of IConfigStore
 */
export class VisualizerConfigStore implements IConfigStore {
  private static readonly CONFIG_SECTION = 'salesforce-metadata-visualizer';
  private changeCallbacks: Array<(key: string, value: ConfigValue) => void> = [];

  constructor() {
    // Listen for configuration changes
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(VisualizerConfigStore.CONFIG_SECTION)) {
        this.notifyChangeCallbacks();
      }
    });
  }

  get<T extends ConfigValue>(key: string, defaultValue?: T): T | undefined {
    const config = vscode.workspace.getConfiguration(VisualizerConfigStore.CONFIG_SECTION);
    return config.get<T>(key, defaultValue as T);
  }

  async set(key: string, value: ConfigValue, scope?: ConfigScope): Promise<void> {
    const config = vscode.workspace.getConfiguration(VisualizerConfigStore.CONFIG_SECTION);
    const target = this.mapConfigScope(scope);
    await config.update(key, value, target);
    this.notifyChangeCallbacks();
  }

  async delete(key: string, scope?: ConfigScope): Promise<void> {
    const config = vscode.workspace.getConfiguration(VisualizerConfigStore.CONFIG_SECTION);
    const target = this.mapConfigScope(scope);
    await config.update(key, undefined, target);
    this.notifyChangeCallbacks();
  }

  has(key: string): boolean {
    const config = vscode.workspace.getConfiguration(VisualizerConfigStore.CONFIG_SECTION);
    const inspect = config.inspect(key);
    return (
      inspect !== undefined &&
      (inspect.globalValue !== undefined ||
        inspect.workspaceValue !== undefined ||
        inspect.workspaceFolderValue !== undefined)
    );
  }

  keys(): string[] {
    const config = vscode.workspace.getConfiguration(VisualizerConfigStore.CONFIG_SECTION);
    return Object.keys(config);
  }

  getSection(prefix: string): Record<string, ConfigValue> {
    const config = vscode.workspace.getConfiguration(VisualizerConfigStore.CONFIG_SECTION);
    const section: Record<string, ConfigValue> = {};

    this.keys().forEach((key) => {
      if (key.startsWith(prefix)) {
        const value = config.get(key);
        if (value !== undefined) {
          section[key] = value as ConfigValue;
        }
      }
    });

    return section;
  }

  onDidChange(callback: (key: string, value: ConfigValue) => void): void {
    this.changeCallbacks.push(callback);
  }

  private mapConfigScope(scope?: ConfigScope): vscode.ConfigurationTarget {
    switch (scope) {
      case ConfigScope.Global:
        return vscode.ConfigurationTarget.Global;
      case ConfigScope.Workspace:
        return vscode.ConfigurationTarget.Workspace;
      case ConfigScope.User:
        return vscode.ConfigurationTarget.Global;
      default:
        return vscode.ConfigurationTarget.Global;
    }
  }

  private notifyChangeCallbacks(): void {
    const config = vscode.workspace.getConfiguration(VisualizerConfigStore.CONFIG_SECTION);
    this.changeCallbacks.forEach((callback) => {
      this.keys().forEach((key) => {
        const value = config.get(key);
        if (value !== undefined) {
          callback(key, value as ConfigValue);
        }
      });
    });
  }
}
