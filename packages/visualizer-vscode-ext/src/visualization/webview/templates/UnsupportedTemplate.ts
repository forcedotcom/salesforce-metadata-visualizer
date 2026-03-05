/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { BaseTemplate, TemplateConfig } from './BaseTemplate';
import { IllustrationLibrary } from './IllustrationLibrary';

/**
 * Generates unsupported file type HTML for webview
 * Uses BaseTemplate for consistent structure and styling
 */
export class UnsupportedTemplate {
  /**
   * Generate unsupported file HTML with message
   */
  public static generate(fileName: string = 'this file'): string {
    const message =
      fileName && fileName !== 'this file'
        ? `"${fileName}" doesn't support visualisation.`
        : "The selected file type doesn't support visualisation";

    const config: TemplateConfig = {
      title: 'Visualisation not supported',
      illustration: {
        type: 'svg',
        content: IllustrationLibrary.getCloudIllustration(),
      },
      heading: {
        text: 'Visualisation not supported',
      },
      content: {
        type: 'simple',
        message,
      },
      containerMaxWidth: '400px',
    };

    return BaseTemplate.generate(config);
  }
}
