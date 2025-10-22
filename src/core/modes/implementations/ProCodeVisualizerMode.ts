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
    const { theme, pluginName, customCss, customScripts, actions } = options;

    // Render header actions if provided (minimal for ProCode)
    const headerActionsHTML = this.renderHeaderActions(actions?.headerActions || []);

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
          ${headerActionsHTML}
          
          <!-- Plugin content -->
          <div class="plugin-content">
            ${pluginHTML}
          </div>
          
          <script src="https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js"></script>
          <script>
            // Acquire VS Code API once and make it globally available
            const vscode = (function() {
              if (typeof acquireVsCodeApi === 'function') {
                return acquireVsCodeApi();
              }
              return null;
            })();
            
            ${this.getScripts()}
            ${this.getActionScripts(actions?.headerActions || [])}
          </script>
          ${customScripts ? `<script>${customScripts}</script>` : ''}
        </body>
      </html>
    `;
  }

  /**
   * Render minimal header with optional actions (ProCode style)
   */
  private renderHeaderActions(headerActions: any[]): string {
    if (!headerActions || headerActions.length === 0) {
      return ''; // No header if no actions
    }

    const actionsHTML = headerActions.map(action => {
      const variant = action.variant || 'secondary';
      const variantClass = `action-btn-${variant}`;
      const icon = action.icon ? `<span class="action-icon">${action.icon}</span>` : '';
      const tooltip = action.tooltip ? `title="${action.tooltip}"` : '';
      
      return `
        <button class="action-btn ${variantClass}" onclick="handleAction_${action.id}()" ${tooltip}>
          ${icon}
          <span class="action-label">${action.label}</span>
        </button>
      `;
    }).join('');

    return `
      <div class="procode-header">
        ${actionsHTML}
      </div>
    `;
  }

  /**
   * Generate JavaScript for action handlers
   */
  private getActionScripts(headerActions: any[] = []): string {
    if (headerActions.length === 0) {
      return '';
    }

    const actionHandlers = headerActions.map(action => `
      function handleAction_${action.id}() {
        vscode.postMessage({ 
          command: 'visualizerAction', 
          payload: { 
            actionId: '${action.id}',
            actionLabel: '${action.label}'
          } 
        });
      }
    `).join('\n');

    return actionHandlers;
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
      
      /* Optional minimal header for actions */
      .procode-header {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 16px;
        background: var(--vscode-editorGroupHeader-tabsBackground);
        border-bottom: 1px solid var(--vscode-panel-border);
      }
      
      /* Action Buttons */
      .action-btn {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 4px 10px;
        border: none;
        border-radius: 2px;
        cursor: pointer;
        font-size: 12px;
        transition: all 0.2s ease;
      }
      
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
        background: rgba(244, 67, 54, 0.1);
        color: #f44336;
        border: 1px solid rgba(244, 67, 54, 0.3);
      }
      
      .action-btn-danger:hover {
        background: rgba(244, 67, 54, 0.2);
        border-color: rgba(244, 67, 54, 0.5);
      }
      
      .action-icon {
        font-size: 12px;
      }
      
      .action-label {
        font-weight: 500;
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
