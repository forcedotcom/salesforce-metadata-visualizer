/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * Generates unsupported file type HTML for webview
 */
export class UnsupportedTemplate {
  /**
   * Generate unsupported file HTML with message
   */
  public static generate(fileName: string = 'this file'): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Unsupported</title>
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
          .unsupported-container {
            max-width: 600px;
            text-align: center;
          }
          .icon {
            font-size: 48px;
            margin-bottom: 20px;
          }
          .title {
            font-size: 18px;
            font-weight: 600;
            margin-bottom: 10px;
          }
          .message {
            font-size: 14px;
            line-height: 1.5;
            opacity: 0.8;
          }
        </style>
      </head>
      <body>
        <div class="unsupported-container">
          <div class="icon">ℹ️</div>
          <div class="title">Visualization Not Available</div>
          <div class="message">
            Visualization is not supported for ${fileName}.<br>
            Please select a supported Salesforce metadata file.
          </div>
        </div>
      </body>
      </html>
    `;
  }
}
