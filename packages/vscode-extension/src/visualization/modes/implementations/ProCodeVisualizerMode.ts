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

    // Filter actions for proCode mode
    const headerActions =
      actions?.headerActions?.filter(
        (action) => !action.visibleInModes || action.visibleInModes.includes('proCode')
      ) || [];
    const footerActions =
      actions?.footerActions?.filter(
        (action) => !action.visibleInModes || action.visibleInModes.includes('proCode')
      ) || [];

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
          ${
            headerActions.length > 0
              ? `
          <!-- Compact header with dynamic actions -->
          <div class="pro-header">
            <div class="header-actions">
              ${this.renderActions(headerActions)}
            </div>
          </div>
          `
              : ''
          }
          
          <!-- Plugin content -->
          <div class="plugin-content">
            ${pluginHTML}
          </div>

          ${
            footerActions.length > 0
              ? `
          <!-- Footer with dynamic actions -->
          <div class="pro-footer">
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
      
      .pro-header {
        padding: 8px 12px;
        background: var(--vscode-editorGroupHeader-tabsBackground);
        border-bottom: 1px solid var(--vscode-panel-border);
        display: flex;
        justify-content: flex-end;
      }

      .pro-footer {
        padding: 8px 12px;
        background: var(--vscode-editorGroupHeader-tabsBackground);
        border-top: 1px solid var(--vscode-panel-border);
        display: flex;
        justify-content: flex-end;
        gap: 8px;
      }

      .header-actions {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .action-btn {
        padding: 4px 10px;
        background: var(--vscode-button-background);
        color: var(--vscode-button-foreground);
        border: none;
        border-radius: 2px;
        cursor: pointer;
        font-size: 12px;
        font-family: var(--vscode-font-family);
      }

      .action-btn:hover {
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
      
      .plugin-content {
        padding: 0;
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
