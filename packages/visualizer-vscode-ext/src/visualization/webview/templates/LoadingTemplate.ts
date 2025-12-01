/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { HtmlUtils } from '../utils/HtmlUtils';

/**
 * Generates loading state HTML for webview
 */
export class LoadingTemplate {
  /**
   * Generate loading HTML with spinner and message
   */
  public static generate(message: string = 'Loading visualization...'): string {
    const content = `
      <div class="viz-flex viz-items-center viz-justify-center viz-h-full">
        <div class="viz-stack viz-text-center">
          <div class="viz-spinner viz-spinner-lg viz-mx-auto viz-mb-4"></div>
          <div class="viz-text-secondary">${HtmlUtils.escapeHtml(message)}</div>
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

    return HtmlUtils.createDocument('Loading...', content, additionalCSS);
  }
}
