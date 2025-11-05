/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/

/**
 * HTML utility functions for webview content
 */
export class HtmlUtils {
  /**
   * Escape HTML special characters to prevent XSS
   */
  public static escapeHtml(text: string): string {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    };
    return text.replace(/[&<>"']/g, (m) => map[m]);
  }

  /**
   * Get VS Code CSS variables for consistent theming
   */
  public static getVSCodeCssVariables(): string {
    return `
      --vscode-editor-background
      --vscode-editor-foreground
      --vscode-font-family
      --vscode-button-background
      --vscode-errorForeground
    `;
  }
}
