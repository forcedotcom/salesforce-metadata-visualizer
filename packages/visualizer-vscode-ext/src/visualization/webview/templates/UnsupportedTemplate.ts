/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { HtmlUtils } from '../utils/HtmlUtils';

/**
 * Generates unsupported file type HTML for webview
 */
export class UnsupportedTemplate {
  /**
   * Generate unsupported file HTML with message
   */
  public static generate(fileName: string = 'this file'): string {
    const escapedFileName = HtmlUtils.escapeHtml(fileName);

    const content = `
      <div class="viz-flex viz-items-center viz-justify-center viz-h-full viz-p-6">
        <div class="viz-alert viz-alert-info viz-max-w-none" style="max-width: 600px;">
          <div class="viz-alert-icon">
            <div style="font-size: 24px;">ℹ️</div>
          </div>
          <div class="viz-alert-content">
            <div class="viz-alert-title viz-text-lg">Visualization Not Available</div>
            <div class="viz-alert-description">
              Visualization is not supported for <strong>${escapedFileName}</strong>.<br>
              Please select a supported Salesforce metadata file.
            </div>
          </div>
        </div>
      </div>
    `;

    const additionalCSS = `
      html, body {
        height: 100vh;
        margin: 0;
        padding: 0;
      }
    `;

    return HtmlUtils.createDocument('Unsupported File Type', content, additionalCSS);
  }
}
