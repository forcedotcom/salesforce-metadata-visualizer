/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import { IConfigStore, ConfigScope, ConfigValue } from '@salesforce/metadata-core-sdk';

/**
 * VS Code implementation of IConfigStore
 */
export class VisualizerConfigStore implements IConfigStore {
  private static readonly CONFIG_SECTION = 'salesforce-metadata-visualizer';

  get<T extends ConfigValue>(key: string, defaultValue?: T): T | undefined {
    const config = vscode.workspace.getConfiguration(VisualizerConfigStore.CONFIG_SECTION);
    return config.get<T>(key, defaultValue as T);
  }

  async set(key: string, value: ConfigValue, scope?: ConfigScope): Promise<void> {
    const config = vscode.workspace.getConfiguration(VisualizerConfigStore.CONFIG_SECTION);
    const target =
      scope === ConfigScope.Workspace
        ? vscode.ConfigurationTarget.Workspace
        : vscode.ConfigurationTarget.Global;
    await config.update(key, value, target);
  }

  async delete(key: string, scope?: ConfigScope): Promise<void> {
    const config = vscode.workspace.getConfiguration(VisualizerConfigStore.CONFIG_SECTION);
    const target =
      scope === ConfigScope.Workspace
        ? vscode.ConfigurationTarget.Workspace
        : vscode.ConfigurationTarget.Global;
    await config.update(key, undefined, target);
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

  getSection(prefix: string): Record<string, ConfigValue> {
    const config = vscode.workspace.getConfiguration(VisualizerConfigStore.CONFIG_SECTION);
    const section: Record<string, ConfigValue> = {};
    const allKeys = Object.keys(config);

    allKeys.forEach((key) => {
      if (key.startsWith(prefix)) {
        const value = config.get(key);
        if (value !== undefined) {
          section[key] = value as ConfigValue;
        }
      }
    });

    return section;
  }
}
