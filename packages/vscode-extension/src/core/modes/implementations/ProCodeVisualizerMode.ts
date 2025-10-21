/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import * as vscode from 'vscode';
import { IVisualizerMode } from '../contracts/IVisualizerMode';
import { ChromeOptions } from '../contracts/ChromeOptions';

/**
 * PRO_CODE mode implementation
 *
 * Target: Pro-code developers who work with XML
 * Layout: Compact side panel with minimal chrome
 * ViewColumn: Beside (doesn't replace editor)
 *
 * Characteristics:
 * - Minimal chrome for maximum content space
 * - Lightweight (doesn't retain state)
 * - Side-by-side with XML editor
 * - Clean, distraction-free visualization
 */
export class ProCodeVisualizerMode implements IVisualizerMode {
  applyChrome(pluginHTML: string, options: ChromeOptions): string {
    const { theme, pluginName, customCss, customScripts } = options;

    return `
      <!DOCTYPE html>
      <html lang="en" data-mode="pro-code" data-theme="${theme}">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>${pluginName}</title>
          <style>${this.getStyles()}</style>
          ${customCss ? `<style>${customCss}</style>` : ''}
        </head>
        <body>
          <!-- Plugin content -->
          <div class="plugin-content">
            ${pluginHTML}
          </div>
          
          <script src="https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js"></script>
          <script>
            const vscode = acquireVsCodeApi();
            ${this.getScripts()}
            ${customScripts || ''}
          </script>
        </body>
      </html>
    `;
  }

  getViewColumn(): vscode.ViewColumn {
    return vscode.ViewColumn.Beside; // Side panel
  }

  getPanelOptions(): vscode.WebviewPanelOptions {
    return {
      retainContextWhenHidden: false, // Lightweight, don't keep state
      enableFindWidget: true,
    };
  }

  getStyles(): string {
    return `
      * {
        box-sizing: border-box;
      }
      
      body {
        margin: 0;
        padding: 0;
        font-family: var(--vscode-font-family);
        font-size: var(--vscode-font-size);
        color: var(--vscode-editor-foreground);
        background: var(--vscode-editor-background);
        overflow: auto;
        height: 100vh;
      }
      
      .plugin-content {
        padding: 16px;
      }
    `;
  }

  getScripts(): string {
    return `
      function switchMode(mode) {
        vscode.postMessage({ command: 'switchMode', payload: { mode } });
      }
      
      console.log('[PRO_CODE Mode] Ready');
    `;
  }
}
