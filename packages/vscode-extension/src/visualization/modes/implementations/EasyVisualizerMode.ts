/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import * as vscode from 'vscode';
import type { VisualizerAction } from 'salesforce-metadata-visualizer-core';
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
    const { theme, pluginName, filePath, enableModeToggle, customCss, customScripts, actions } =
      options;

    // Filter actions for easyMode
    const headerActions =
      actions?.headerActions?.filter(
        (action) => !action.visibleInModes || action.visibleInModes.includes('easyMode')
      ) || [];
    const footerActions =
      actions?.footerActions?.filter(
        (action) => !action.visibleInModes || action.visibleInModes.includes('easyMode')
      ) || [];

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
          ${
            headerActions.length > 0
              ? `
          <!-- Rich header with dynamic actions -->
          <div class="easy-header">
            <div class="header-content">
              <h1>${pluginName}</h1>
              <span class="file-path">${filePath}</span>
            </div>
            <div class="header-actions">
              ${this.renderActions(headerActions)}
              ${enableModeToggle ? '<button class="mode-toggle-btn" onclick="switchMode(\'proCode\')">Switch to Pro Code</button>' : ''}
            </div>
          </div>
          `
              : ''
          }
          
          <!-- Plugin content container -->
          <div class="plugin-content-container">
            ${pluginHTML}
          </div>
          
          ${
            footerActions.length > 0
              ? `
          <!-- Footer with dynamic actions -->
          <div class="easy-footer">
            ${this.renderActions(footerActions)}
          </div>
          `
              : ''
          }
          
          <script src="https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js"></script>
          <script>
            // Acquire VS Code API once and make it globally accessible
            const vscode = (function() {
              return typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : null;
            })();
          </script>
          <script>
            // Mode scripts
            ${this.getScripts()}
          </script>
          <script>
            // Action handlers (can use global vscode)
            ${this.getActionHandlers(headerActions.concat(footerActions))}
          </script>
          <script>
            // Plugin scripts (can use global vscode)
            ${customScripts || ''}
          </script>
        </body>
      </html>
    `;
  }

  /**
   * Render action buttons as HTML
   */
  private renderActions(actions: VisualizerAction[]): string {
    return actions
      .map((action) => {
        const variant = action.variant || 'secondary';
        const variantClass = `action-btn-${variant}`;
        return `
        <button 
          class="action-btn ${variantClass}" 
          onclick="handleAction_${action.id}()"
          title="${action.tooltip || action.label}">
          ${action.icon ? action.icon + ' ' : ''}${action.label}
        </button>
      `;
      })
      .join('');
  }

  /**
   * Generate JavaScript handlers for actions
   */
  private getActionHandlers(actions: VisualizerAction[]): string {
    return actions
      .map(
        (action) => `
      function handleAction_${action.id}() {
        vscode.postMessage({ 
          command: 'visualizerAction', 
          payload: { actionId: '${action.id}' } 
        });
      }
    `
      )
      .join('');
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

      .header-actions {
        display: flex;
        align-items: center;
        gap: 8px;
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
      
      .action-btn,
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
      
      .action-btn:hover,
      .easy-toolbar button:hover,
      .easy-header button:hover {
        background: var(--vscode-button-hoverBackground);
      }

      /* Action button variants */
      .action-btn-primary {
        background: var(--vscode-button-background);
        color: var(--vscode-button-foreground);
      }

      .action-btn-primary:hover {
        background: var(--vscode-button-hoverBackground);
      }

      .action-btn-secondary {
        background: var(--vscode-button-secondaryBackground);
        color: var(--vscode-button-secondaryForeground);
      }

      .action-btn-secondary:hover {
        background: var(--vscode-button-secondaryHoverBackground);
      }

      .action-btn-danger {
        background: #f14c4c;
        color: white;
      }

      .action-btn-danger:hover {
        background: #d93a3a;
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
        background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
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
    `;
  }
}
