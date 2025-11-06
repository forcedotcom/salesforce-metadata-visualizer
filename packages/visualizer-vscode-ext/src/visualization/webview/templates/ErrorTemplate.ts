/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { HtmlUtils } from '../utils/HtmlUtils';

/**
 * Generates error state HTML for webview
 */
export class ErrorTemplate {
  /**
   * Generate error HTML with icon and message
   */
  public static generate(error: string): string {
    const escapedError = HtmlUtils.escapeHtml(error);

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Error</title>
        <style>
          body {
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
            margin: 0;
            background: var(--vscode-editor-background);
            color: var(--vscode-editor-foreground);
            font-family: var(--vscode-font-family);
            padding: 20px;
          }
          .error-container {
            max-width: 600px;
            text-align: center;
          }
          .error-icon {
            font-size: 48px;
            margin-bottom: 20px;
          }
          .error-title {
            font-size: 18px;
            font-weight: 600;
            margin-bottom: 10px;
            color: var(--vscode-errorForeground);
          }
          .error-message {
            font-size: 14px;
            line-height: 1.5;
            opacity: 0.9;
            word-wrap: break-word;
          }
        </style>
      </head>
      <body>
        <div class="error-container">
          <div class="error-icon">❌</div>
          <div class="error-title">Visualization Error</div>
          <div class="error-message">${escapedError}</div>
        </div>
      </body>
      </html>
    `;
  }
}
