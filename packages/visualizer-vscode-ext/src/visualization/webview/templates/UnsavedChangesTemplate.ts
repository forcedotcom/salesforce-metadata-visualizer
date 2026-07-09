/**
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { BaseTemplate, TemplateConfig } from './BaseTemplate';
import { IllustrationLibrary } from './IllustrationLibrary';

/**
 * Generates unsaved changes state HTML for webview
 * Uses BaseTemplate for consistent structure and styling
 */
export class UnsavedChangesTemplate {
  /**
   * Generate unsaved changes HTML with illustration and message.
   * Header is not shown; extension applies layout with showHeader: false.
   */
  public static generate(): string {
    const config: TemplateConfig = {
      title: 'Unsaved Changes',
      illustration: {
        type: 'svg',
        content: IllustrationLibrary.getUnsavedChangesIllustration(),
      },
      heading: {
        text: 'Unsaved changes detected',
      },
      content: {
        type: 'simple',
        customHtml: `
      <div class="subtitle">Save your file to get the latest metadata view.</div>
    `,
      },
      containerMaxWidth: '640px',
    };

    return BaseTemplate.generate(config);
  }
}
