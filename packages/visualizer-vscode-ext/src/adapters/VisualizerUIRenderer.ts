/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as vscode from 'vscode';
import {
  IUIRenderer,
  IPanel,
  PanelOptions,
  PanelPosition,
  NotificationSeverity,
} from 'salesforce-metadata-visualizer-core';

/**
 * VS Code Panel implementation
 */
class VisualizerPanel implements IPanel {
  private panel: vscode.WebviewPanel;
  private disposeCallbacks: Array<() => void> = [];

  constructor(panel: vscode.WebviewPanel) {
    this.panel = panel;

    // Setup disposal listener
    this.panel.onDidDispose(() => {
      this.disposeCallbacks.forEach((cb) => cb());
    });
  }

  setContent(html: string): void {
    this.panel.webview.html = html;
  }

  setTitle(title: string): void {
    this.panel.title = title;
  }

  show(): void {
    this.panel.reveal();
  }

  hide(): void {
    // VS Code doesn't have a hide method, just dispose
    // Or we can keep it visible but minimize
  }

  dispose(): void {
    this.panel.dispose();
  }

  isVisible(): boolean {
    return this.panel.visible;
  }

  postMessage(message: unknown): void {
    this.panel.webview.postMessage(message);
  }

  onDidReceiveMessage(callback: (message: unknown) => void): void {
    this.panel.webview.onDidReceiveMessage(callback);
  }

  onDidDispose(callback: () => void): void {
    this.disposeCallbacks.push(callback);
  }
}

/**
 * VS Code implementation of IUIRenderer
 */
export class VisualizerUIRenderer implements IUIRenderer {
  async createPanel(options: PanelOptions): Promise<IPanel> {
    const viewColumn = this.mapPanelPosition(options.position);

    const panel = vscode.window.createWebviewPanel(
      options.title.toLowerCase().replace(/\s+/g, '-'),
      options.title,
      viewColumn,
      {
        enableScripts: options.enableScripts ?? true,
        retainContextWhenHidden: options.retainContextWhenHidden ?? true,
      }
    );

    return new VisualizerPanel(panel);
  }

  async showNotification(
    message: string,
    severity: NotificationSeverity = NotificationSeverity.Info,
    actions?: string[]
  ): Promise<string | undefined> {
    const items = actions || [];

    switch (severity) {
      case NotificationSeverity.Error:
        return vscode.window.showErrorMessage(message, ...items);
      case NotificationSeverity.Warning:
        return vscode.window.showWarningMessage(message, ...items);
      case NotificationSeverity.Info:
      default:
        return vscode.window.showInformationMessage(message, ...items);
    }
  }

  async showProgress<T>(
    title: string,
    task: (progress: (message: string, increment?: number) => void) => Promise<T>
  ): Promise<T> {
    return vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title,
        cancellable: false,
      },
      async (progress) => {
        return task((message: string, increment?: number) => {
          progress.report({
            message,
            increment,
          });
        });
      }
    );
  }

  async showQuickPick(
    items: string[],
    options?: { placeHolder?: string }
  ): Promise<string | undefined> {
    return vscode.window.showQuickPick(items, {
      placeHolder: options?.placeHolder,
    });
  }

  async showInputBox(options?: { prompt?: string; value?: string }): Promise<string | undefined> {
    return vscode.window.showInputBox({
      prompt: options?.prompt,
      value: options?.value,
    });
  }

  getTheme(): 'light' | 'dark' | 'high-contrast' {
    const kind = vscode.window.activeColorTheme.kind;
    switch (kind) {
      case vscode.ColorThemeKind.Light:
        return 'light';
      case vscode.ColorThemeKind.Dark:
        return 'dark';
      case vscode.ColorThemeKind.HighContrast:
      case vscode.ColorThemeKind.HighContrastLight:
        return 'high-contrast';
      default:
        return 'dark';
    }
  }

  onDidChangeTheme(callback: (theme: 'light' | 'dark' | 'high-contrast') => void): void {
    vscode.window.onDidChangeActiveColorTheme(() => {
      callback(this.getTheme());
    });
  }

  private mapPanelPosition(position?: PanelPosition): vscode.ViewColumn {
    switch (position) {
      case PanelPosition.Active:
        return vscode.ViewColumn.Active;
      case PanelPosition.Beside:
        return vscode.ViewColumn.Beside;
      case PanelPosition.One:
        return vscode.ViewColumn.One;
      case PanelPosition.Two:
        return vscode.ViewColumn.Two;
      case PanelPosition.Three:
        return vscode.ViewColumn.Three;
      default:
        return vscode.ViewColumn.Beside;
    }
  }
}
