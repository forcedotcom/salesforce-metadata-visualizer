/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import * as vscode from 'vscode';
import { IVisualizerMode } from '../contracts/IVisualizerMode';
import { ChromeOptions } from '../contracts/ChromeOptions';

/**
 * EASY_MODE implementation
 *
 * Target: Low-code users, admins who prefer visual interfaces
 * Layout: Full-screen with rich chrome for immersive editing
 * ViewColumn: Active (replaces editor)
 *
 * Characteristics:
 * - Rich header with file info
 * - Full toolbar with visual editing controls
 * - Footer with action buttons
 * - Retains state for editing workflow
 * - Spacious layout with centered content
 *
 * Status: Architectural scaffolding (full implementation is TODO)
 */
export class EasyVisualizerMode implements IVisualizerMode {
  applyChrome(pluginHTML: string, options: ChromeOptions): string {
    const { theme, pluginName, filePath, enableModeToggle, customCss, customScripts } = options;

    return `
      <!DOCTYPE html>
      <html lang="en" data-mode="easy-mode" data-theme="${theme}">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>${pluginName} - Easy Mode</title>
          <style>${this.getStyles()}</style>
          ${customCss ? `<style>${customCss}</style>` : ''}
        </head>
        <body>
          <!-- Rich header -->
          <div class="easy-header">
            <div class="header-content">
              <h1>${pluginName}</h1>
              <span class="file-path">${filePath}</span>
            </div>
            ${enableModeToggle ? '<button class="mode-toggle-btn" onclick="switchMode(\'proCode\')">Switch to Pro Code</button>' : ''}
          </div>
          
          <!-- Full toolbar -->
          <div class="easy-toolbar">
            <button onclick="showXML()">📄 View XML</button>
            <button onclick="saveChanges()">💾 Save</button>
            <button onclick="validate()">✓ Validate</button>
            <span class="divider"></span>
            <button onclick="exportVisualization()">📤 Export</button>
            <span class="divider"></span>
            <button onclick="close()">✕ Close</button>
          </div>
          
          <!-- Plugin content container -->
          <div class="plugin-content-container">
            ${pluginHTML}
          </div>
          
          <!-- Footer -->
          <div class="easy-footer">
            <button onclick="resetChanges()">Reset</button>
            <button onclick="close()">Cancel</button>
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
    return vscode.ViewColumn.Active; // Replace editor
  }

  getPanelOptions(): vscode.WebviewPanelOptions {
    return {
      retainContextWhenHidden: true, // Keep state for editing workflow
      enableFindWidget: false,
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
        overflow: hidden;
        display: flex;
        flex-direction: column;
        height: 100vh;
      }
      
      .easy-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 20px;
        background: var(--vscode-titleBar-activeBackground);
        color: var(--vscode-titleBar-activeForeground);
        border-bottom: 1px solid var(--vscode-panel-border);
        flex-shrink: 0;
      }
      
      .easy-header .header-content {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      
      .easy-header h1 {
        margin: 0;
        font-size: 18px;
        font-weight: 600;
      }
      
      .easy-header .file-path {
        font-size: 12px;
        opacity: 0.7;
      }
      
      .easy-toolbar {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 20px;
        background: var(--vscode-editorGroupHeader-tabsBackground);
        border-bottom: 1px solid var(--vscode-panel-border);
        flex-shrink: 0;
      }
      
      .easy-toolbar button,
      .easy-header button {
        padding: 6px 14px;
        background: var(--vscode-button-background);
        color: var(--vscode-button-foreground);
        border: none;
        border-radius: 2px;
        cursor: pointer;
        font-size: 13px;
      }
      
      .easy-toolbar button:hover,
      .easy-header button:hover {
        background: var(--vscode-button-hoverBackground);
      }
      
      .easy-toolbar .divider {
        width: 1px;
        height: 20px;
        background: var(--vscode-panel-border);
      }
      
      .plugin-content-container {
        flex: 1;
        overflow: auto;
        padding: 20px;
        background: var(--vscode-editor-background);
      }
      
      .easy-footer {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
        padding: 10px 20px;
        background: var(--vscode-editorGroupHeader-tabsBackground);
        border-top: 1px solid var(--vscode-panel-border);
        flex-shrink: 0;
      }
      
      .easy-footer button {
        padding: 6px 14px;
        background: var(--vscode-button-background);
        color: var(--vscode-button-foreground);
        border: none;
        border-radius: 2px;
        cursor: pointer;
        font-size: 13px;
      }
      
      .easy-footer button:hover {
        background: var(--vscode-button-hoverBackground);
      }
    `;
  }

  getScripts(): string {
    return `
      function switchMode(mode) {
        vscode.postMessage({ command: 'switchMode', payload: { mode } });
      }
      
      function showXML() {
        vscode.postMessage({ command: 'showXML', payload: {} });
      }
      
      function saveChanges() {
        vscode.postMessage({ command: 'saveChanges', payload: {} });
      }
      
      function validate() {
        vscode.postMessage({ command: 'validate', payload: {} });
      }
      
      function exportVisualization() {
        vscode.postMessage({ command: 'export', payload: {} });
      }
      
      function resetChanges() {
        if (confirm('Are you sure you want to reset all changes?')) {
          vscode.postMessage({ command: 'reset', payload: {} });
        }
      }
      
      function close() {
        vscode.postMessage({ command: 'close', payload: {} });
      }
      
      console.log('[EASY_MODE] Ready');
    `;
  }
}
