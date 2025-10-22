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
    const { theme, pluginName, filePath, enableModeToggle, customCss, customScripts, actions } = options;

    // Render header actions if provided
    const headerActionsHTML = this.renderHeaderActions(actions?.headerActions || [], enableModeToggle);
    
    // Render footer actions if provided
    const footerActionsHTML = this.renderFooterActions(actions?.footerActions || []);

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
          ${headerActionsHTML}
          
          <!-- Plugin content container -->
          <div class="plugin-content-container">
            ${pluginHTML}
          </div>
          
          ${footerActionsHTML}
          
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
            ${this.getActionScripts(actions?.headerActions, actions?.footerActions)}
          </script>
          ${customScripts ? `<script>${customScripts}</script>` : ''}
        </body>
      </html>
    `;
  }

  /**
   * Render header with optional actions
   */
  private renderHeaderActions(headerActions: any[], enableModeToggle: boolean): string {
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

    const modeToggleBtn = enableModeToggle 
      ? '<button class="mode-toggle-btn" onclick="switchMode(\'proCode\')">Switch to Pro Code</button>' 
      : '';

    return `
      <div class="easy-header">
        <div class="header-actions">
          ${actionsHTML}
        </div>
        ${modeToggleBtn}
      </div>
    `;
  }

  /**
   * Render footer with optional actions
   */
  private renderFooterActions(footerActions: any[]): string {
    if (!footerActions || footerActions.length === 0) {
      return ''; // No footer if no actions
    }

    const actionsHTML = footerActions.map(action => {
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
      <div class="easy-footer">
        ${actionsHTML}
      </div>
    `;
  }

  /**
   * Generate JavaScript for action handlers
   */
  private getActionScripts(headerActions: any[] = [], footerActions: any[] = []): string {
    const allActions = [...headerActions, ...footerActions];
    
    if (allActions.length === 0) {
      return '';
    }

    const actionHandlers = allActions.map(action => `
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
      
      /* Header */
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
      
      .header-actions {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      
      /* Footer */
      .easy-footer {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
        padding: 10px 20px;
        background: var(--vscode-editorGroupHeader-tabsBackground);
        border-top: 1px solid var(--vscode-panel-border);
        flex-shrink: 0;
      }
      
      /* Action Buttons */
      .action-btn {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 6px 14px;
        border: none;
        border-radius: 2px;
        cursor: pointer;
        font-size: 13px;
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
        font-size: 14px;
      }
      
      .action-label {
        font-weight: 500;
      }
      
      /* Mode Toggle Button */
      .mode-toggle-btn {
        padding: 6px 14px;
        background: var(--vscode-button-secondaryBackground);
        color: var(--vscode-button-secondaryForeground);
        border: none;
        border-radius: 2px;
        cursor: pointer;
        font-size: 13px;
      }
      
      .mode-toggle-btn:hover {
        background: var(--vscode-button-secondaryHoverBackground);
      }
      
      /* Content Container */
      .plugin-content-container {
        flex: 1;
        overflow: auto;
        padding: 20px;
        background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
      }
    `;
  }

  getScripts(): string {
    return `
      function switchMode(mode) {
        vscode.postMessage({ command: 'switchMode', payload: { mode } });
      }
      
      console.log('[EASY_MODE] Ready');
    `;
  }
}
