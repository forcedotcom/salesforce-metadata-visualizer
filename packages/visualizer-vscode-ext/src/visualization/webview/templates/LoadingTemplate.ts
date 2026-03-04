/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { BaseTemplate, TemplateConfig } from './BaseTemplate';

/**
 * Generates loading state HTML for webview
 * Uses BaseTemplate for consistent structure and styling
 */
export class LoadingTemplate {
  /**
   * Generate loading HTML with spinner and message.
   * Header is not shown for loading; extension applies layout with showHeader: false.
   */
  public static generate(message: string = 'Loading visualization...'): string {
    const config: TemplateConfig = {
      title: 'Loading...',
      illustration: {
        type: 'spinner',
        content: '',
      },
      heading: {
        text: message,
        className: 'loading-subtitle',
      },
      content: {
        type: 'simple',
      },
      containerMaxWidth: '400px',
    };

    return BaseTemplate.generate(config);
  }
}
