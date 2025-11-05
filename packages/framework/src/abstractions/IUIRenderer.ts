/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * UI Panel position/location
 **/
export enum PanelPosition {
  Beside = 'beside',
  Active = 'active',
  One = 'one',
  Two = 'two',
  Three = 'three',
}

/**
 * UI panel options
 */
export interface PanelOptions {
  title: string;
  position?: PanelPosition;
  preserveFocus?: boolean;
  enableScripts?: boolean;
  retainContextWhenHidden?: boolean;
}

/**
 * UI Panel handle
 */
export interface IPanel {
  /**
   * Set HTML content
   */
  setContent(html: string): void;

  /**
   * Set title
   */
  setTitle(title: string): void;

  /**
   * Show panel
   */
  show(): void;

  /**
   * Hide panel
   */
  hide(): void;

  /**
   * Dispose panel
   */
  dispose(): void;

  /**
   * Check if panel is visible
   */
  isVisible(): boolean;

  /**
   * Post message to webview/panel
   */
  postMessage(message: unknown): void;

  /**
   * Listen for messages from webview/panel
   */
  onDidReceiveMessage(callback: (message: unknown) => void): void;

  /**
   * Listen for panel disposal
   */
  onDidDispose(callback: () => void): void;
}

/**
 * Notification severity
 */
export enum NotificationSeverity {
  Info = 'info',
  Warning = 'warning',
  Error = 'error',
}

/**
 * Platform-agnostic UI renderer interface
 *
 * Different platforms implement this differently:
 * - VS Code: Uses WebviewPanel, notifications
 * - Node.js: Writes to files or stdout
 * - Browser: Manipulates DOM
 */
export interface IUIRenderer {
  /**
   * Create a UI panel for rendering visualizations
   */
  createPanel(options: PanelOptions): Promise<IPanel>;

  /**
   * Show notification message
   */
  showNotification(
    message: string,
    severity?: NotificationSeverity,
    actions?: string[]
  ): Promise<string | undefined>;

  /**
   * Show progress indicator
   */
  showProgress<T>(
    title: string,
    task: (progress: (message: string, increment?: number) => void) => Promise<T>
  ): Promise<T>;

  /**
   * Show quick pick menu
   */
  showQuickPick(items: string[], options?: { placeHolder?: string }): Promise<string | undefined>;

  /**
   * Show input box
   */
  showInputBox(options?: { prompt?: string; value?: string }): Promise<string | undefined>;

  /**
   * Get current theme
   */
  getTheme(): 'light' | 'dark' | 'high-contrast';

  /**
   * Listen for theme changes
   */
  onDidChangeTheme(callback: (theme: 'light' | 'dark' | 'high-contrast') => void): void;
}
