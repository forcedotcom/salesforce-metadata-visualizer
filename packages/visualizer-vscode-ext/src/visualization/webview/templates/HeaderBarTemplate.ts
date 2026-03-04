/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { HtmlUtils } from '../utils/HtmlUtils';

/**
 * Configuration for header bar
 */
export interface HeaderBarConfig {
  /** Filename to display in the header */
  fileName: string;
  /** SVG content for settings icon (should use currentColor for theming) */
  settingsIconSvg: string;
}

/**
 * Generates header bar HTML for visualization webview.
 * Displays filename and a settings gear icon that opens extension settings.
 */
export class HeaderBarTemplate {
  /**
   * CSS styles for the header bar using VS Code CSS variables
   */
  private static getStyles(): string {
    return `
      <style>
        /* When header bar is present: body must not scroll (avoids scrollbar flicker when switching loading/error) */
        body:has(> .viz-wrapper) {
          display: block;
          padding: 0;
          margin: 0;
          justify-content: flex-start;
          align-items: stretch;
          min-height: 0;
          overflow: hidden;
        }
        /* Fill viewport so only .viz-content scrolls; avoids body scrollbar appearing/disappearing on content change */
        .viz-wrapper {
          display: flex;
          flex-direction: column;
          width: 100%;
          height: 100vh;
          overflow: hidden;
        }
        .viz-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 6px 12px;
          background: var(--vscode-editorGroupHeader-tabsBackground, #252526);
          border-bottom: 1px solid var(--vscode-panel-border, #454545);
          flex-shrink: 0;
          min-height: 32px;
          box-sizing: border-box;
        }
        .viz-filename {
          font-size: 12px;
          font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, sans-serif);
          color: var(--vscode-foreground, #cccccc);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          flex: 1;
          margin-right: 8px;
        }
        .viz-settings-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 24px;
          height: 24px;
          padding: 0;
          border: none;
          background: transparent;
          color: var(--vscode-icon-foreground, #c5c5c5);
          cursor: pointer;
          border-radius: 3px;
          transition: background-color 0.1s ease;
        }
        .viz-settings-btn:hover {
          background: var(--vscode-toolbar-hoverBackground, rgba(90, 93, 94, 0.31));
        }
        .viz-settings-btn:active {
          background: var(--vscode-toolbar-activeBackground, rgba(99, 102, 103, 0.31));
        }
        .viz-settings-btn svg {
          width: 16px;
          height: 16px;
        }
        .viz-content {
          flex: 1;
          overflow: auto;
        }
        /* Center the main content block horizontally inside viz-content (loading/error templates) */
        .viz-content:has(> .container) {
          flex: 1;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
        }
        /* Ensure plugin iframe/content fills viz-content; .container uses its natural height */
        .viz-content > *:not(.container) {
          height: 100%;
        }
      </style>
    `;
  }

  /**
   * JavaScript for handling settings button click.
   * Sends message with type 'openSettings' to the extension.
   */
  private static getScript(): string {
    return `
      <script>
        (function() {
          const vscode = window.getHostApi();

          // Make openSettings available globally
          window.openVizSettings = function() {
            if (vscode) {
              vscode.postMessage({ type: 'openSettings' });
            } else {
              console.warn('[Visualizer] VS Code API not available');
            }
          };
        })();
      </script>
    `;
  }

  /**
   * Fragment for embedding header bar into another document (e.g. loading/error templates).
   * Returns opening wrapper + header; caller must append main content then close with </div></div>.
   */
  public static getHeaderBarFragment(config: HeaderBarConfig): {
    headerHtml: string;
    styles: string;
    script: string;
  } {
    const headerHtml = this.generateHeaderHtml(config);
    return {
      headerHtml: `<div class="viz-wrapper">${headerHtml}<div class="viz-content">`,
      styles: this.getStyles(),
      script: this.getScript(),
    };
  }

  /**
   * Generate the header bar HTML element
   */
  private static generateHeaderHtml(config: HeaderBarConfig): string {
    const escapedFileName = HtmlUtils.escapeHtml(config.fileName);

    return `
      <div class="viz-header">
        <span class="viz-filename" title="${escapedFileName}">${escapedFileName}</span>
        <button class="viz-settings-btn" title="Open Salesforce Metadata Visualizer Settings" onclick="openVizSettings()">
          ${config.settingsIconSvg}
        </button>
      </div>
    `;
  }

  /**
   * Wrap existing HTML content with header bar.
   *
   * Injects styles into <head>, wraps body content with header and content wrapper,
   * and adds script before </body>.
   *
   * @param html Existing HTML content to wrap
   * @param config Header bar configuration
   * @returns HTML wrapped with header bar
   */
  public static wrapContent(html: string, config: HeaderBarConfig): string {
    const styles = this.getStyles();
    const script = this.getScript();
    const headerHtml = this.generateHeaderHtml(config);

    let wrappedHtml = html;

    // Inject styles before </head>
    if (wrappedHtml.includes('</head>')) {
      wrappedHtml = wrappedHtml.replace('</head>', `${styles}</head>`);
    } else {
      // No head tag, prepend styles
      wrappedHtml = styles + wrappedHtml;
    }

    // Inject script before </body>
    if (wrappedHtml.includes('</body>')) {
      wrappedHtml = wrappedHtml.replace('</body>', `${script}</body>`);
    } else {
      // No body tag, append script
      wrappedHtml = wrappedHtml + script;
    }

    // Wrap body content with header and content wrapper
    // Find <body...> tag and inject header after it
    const bodyTagRegex = /<body([^>]*)>/i;
    const bodyMatch = wrappedHtml.match(bodyTagRegex);

    if (bodyMatch) {
      const bodyAttributes = bodyMatch[1] || '';

      // Replace body tag with wrapped version
      wrappedHtml = wrappedHtml.replace(
        bodyTagRegex,
        `<body${bodyAttributes}><div class="viz-wrapper">${headerHtml}<div class="viz-content">`
      );

      // Close the wrapper divs before </body>
      wrappedHtml = wrappedHtml.replace('</body>', '</div></div></body>');
    }

    return wrappedHtml;
  }
}
