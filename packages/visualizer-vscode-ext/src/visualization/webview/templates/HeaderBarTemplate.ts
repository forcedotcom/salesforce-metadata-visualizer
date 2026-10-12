/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { HtmlUtils } from '../utils/HtmlUtils';

/**
 * Configuration for header bar (filename only; settings icon is fixed in template).
 */
export interface HeaderBarConfig {
  /** Filename to display in the header */
  fileName: string;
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
          background: var(--vscode-titleBar-activeBackground, #252526);
          border-bottom: 1px solid var(--vscode-panel-border, #454545);
          flex-shrink: 0;
          min-height: 32px;
          box-sizing: border-box;
        }
        .viz-filename {
          font-size: 12px;
          font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, sans-serif);
          color: var(--vscode-titleBar-activeForeground, var(--vscode-foreground, #cccccc));
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          flex: 1;
          margin-right: 8px;
        }
        /* Slot for host-adjacent controls (e.g. the vibe-edit select-mode toggle,
           which the plugin portals here from the same document — no iframe). Sits
           between the filename and the settings gear. */
        .viz-header-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-right: 8px;
          flex-shrink: 0;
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
          color: var(--vscode-titleBar-activeForeground, var(--vscode-icon-foreground, #c5c5c5));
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
          position: relative;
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

          // Attach event listener to settings button
          document.addEventListener('DOMContentLoaded', function() {
            const settingsBtn = document.querySelector('.viz-settings-btn');
            if (settingsBtn) {
              settingsBtn.addEventListener('click', function() {
                if (vscode) {
                  vscode.postMessage({ type: 'openSettings' });
                } else {
                  console.warn('[Visualizer] VS Code API not available');
                }
              });
            }
          });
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
        <div class="viz-header-actions" id="viz-header-actions" role="group" aria-label="Visualizer actions"></div>
        <button class="viz-settings-btn" title="Open Salesforce Metadata Visualizer Settings">
          <svg width="16" height="16" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M15.5733 9.08667L18 9.6V12.4L15.5733 12.9133L16.9733 14.9667L14.9667 16.9267L12.9133 15.5733L12.4 18H9.6L9.08667 15.5733L7.03333 16.9733L5.07333 14.9667L6.42667 12.9133L4 12.4V9.6L6.42667 9.08667L5.07333 7.03333L7.03333 5.02667L9.08667 6.42667L9.6 4H12.4L12.9133 6.42667L14.9667 5.02667L16.9733 7.03333L15.5733 9.08667ZM14.6867 12.0733L17.02 11.6067V10.44L14.6867 9.92667L14.36 9.18L15.6667 7.17333L14.8733 6.33333L12.8667 7.68667L12.0733 7.36L11.6067 5.02667H10.44L9.97333 7.36L9.22667 7.68667L7.22 6.33333L6.38 7.17333L7.73333 9.18L7.40667 9.92667L5.07333 10.44V11.6067L7.40667 12.0733L7.73333 12.82L6.38 14.8267L7.22 15.6667L9.22667 14.3133L9.97333 14.64L10.44 16.9733H11.6067L12.0733 14.64L12.8667 14.3133L14.8733 15.6667L15.6667 14.8267L14.36 12.82L14.6867 12.0733ZM9.88 9.32C10.2222 9.10222 10.5956 8.99333 11 8.99333C11.56 8.99333 12.0267 9.19556 12.4 9.6C12.8044 9.97333 13.0067 10.44 13.0067 11C13.0067 11.4667 12.8511 11.8867 12.54 12.26C12.2289 12.6333 11.84 12.8667 11.3733 12.96C10.9067 13.0533 10.4556 12.9911 10.02 12.7733C9.61556 12.5556 9.32 12.2289 9.13333 11.7933C8.97778 11.3267 8.96222 10.8756 9.08667 10.44C9.21111 9.97333 9.47556 9.6 9.88 9.32ZM10.44 11.84C10.6267 11.9333 10.8133 11.98 11 11.98C11.28 11.98 11.5133 11.8867 11.7 11.7C11.8867 11.5133 11.98 11.2956 11.98 11.0467C11.98 10.7667 11.9022 10.5489 11.7467 10.3933C11.6222 10.2067 11.4356 10.0978 11.1867 10.0667C10.9689 10.0044 10.7511 10.0356 10.5333 10.16C10.3156 10.2533 10.16 10.4089 10.0667 10.6267C9.97333 10.8444 9.95778 11.0778 10.02 11.3267C10.1133 11.5444 10.2533 11.7156 10.44 11.84Z" fill="currentColor"/></svg>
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
