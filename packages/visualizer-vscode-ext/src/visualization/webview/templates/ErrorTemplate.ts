/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { PluginError, ErrorCategory } from '@salesforce/metadata-core-sdk';
import { HtmlUtils } from '../utils/HtmlUtils';
import { BaseTemplate, TemplateConfig } from './BaseTemplate';
import { IllustrationLibrary } from './IllustrationLibrary';
import { IconLibrary } from './IconLibrary';
import errorPanelScript from './scripts/errorPanel.js?raw';

/**
 * Generates error HTML for displaying the current plugin error
 * Uses BaseTemplate for consistent structure and styling
 */
export class ErrorTemplate {
  /**
   * Generate error panel HTML.
   * Header bar is applied by the extension via layout when showing this content.
   *
   * @param error - The current plugin error to display, or null for empty state
   * @returns HTML string for the error panel
   */
  public static generate(error: PluginError | null): string {
    if (!error) {
      return this.generateEmptyState();
    }

    const hasStackTrace = Boolean(error.stackTrace);
    const headingText = this.getHeadingFromCategory(error.category);

    const config: TemplateConfig = {
      title: headingText,
      illustration: {
        type: 'svg',
        content: IllustrationLibrary.getErrorIllustration(),
      },
      heading: {
        text: headingText,
        icon: IconLibrary.getErrorIcon(),
        className: 'title error-title',
      },
      content: {
        type: 'structured',
        customHtml: this.buildErrorContent(error),
      },
      actions: [
        ...(hasStackTrace
          ? [
              {
                label: 'Copy Error',
                icon: IconLibrary.getCopyIcon(),
                type: 'secondary' as const,
                onClick: 'copyError',
                ariaLabel: 'Copy error details to clipboard',
              },
            ]
          : []),
        {
          label: 'Retry',
          icon: IconLibrary.getRetryIcon(),
          type: 'primary',
          onClick: 'retryVisualization',
          ariaLabel: 'Retry visualization',
        },
      ],
      scripts: errorPanelScript,
    };

    return BaseTemplate.generate(config);
  }

  /**
   * Build error content HTML for the single current error.
   */
  private static buildErrorContent(error: PluginError): string {
    return this.renderErrorItem(error);
  }

  /**
   * Render a single error item (file, error message, optional stack trace).
   */
  private static renderErrorItem(error: PluginError): string {
    const escapedMessage = HtmlUtils.escapeHtml(error.message);
    const escapedStackTrace = error.stackTrace ? HtmlUtils.escapeHtml(error.stackTrace) : '';
    const fileName = ErrorTemplate.getDisplayFileName(error.filePath);
    const stackTraceSection = escapedStackTrace
      ? ErrorTemplate.renderStackTraceSection(escapedStackTrace)
      : '';

    return `
      <div class="error-item">
        <div class="section">
          <div class="section-label">File</div>
          <div class="info-box">
            ${IconLibrary.getFileIcon()}
            ${fileName}
          </div>
        </div>
        <div class="section">
          <div class="section-label">Error</div>
          <div class="error-box">
            ${IconLibrary.getSmallErrorIcon()}
            ${escapedMessage}
          </div>
        </div>
        ${stackTraceSection}
      </div>
    `;
  }

  private static getDisplayFileName(filePath?: string): string {
    if (!filePath) {
      return 'Unknown';
    }
    const basename = filePath.split('/').pop() || filePath;
    return HtmlUtils.escapeHtml(basename);
  }

  private static renderStackTraceSection(escapedStackTrace: string): string {
    return `
        <div class="section">
          <div class="section-label">Stack Trace</div>
          <div class="stack-trace-box">
            <pre>${escapedStackTrace}</pre>
          </div>
        </div>
        `;
  }

  /**
   * Generate empty state HTML when there are no errors
   */
  private static generateEmptyState(): string {
    const config: TemplateConfig = {
      title: 'No Errors',
      illustration: {
        type: 'svg',
        content: IllustrationLibrary.getErrorIllustration(),
      },
      heading: {
        text: 'No Errors',
      },
      content: {
        type: 'simple',
        message: 'All visualizations are running smoothly.',
      },
    };

    return BaseTemplate.generate(config);
  }

  /**
   * Get heading text from error category
   */
  private static getHeadingFromCategory(category: ErrorCategory): string {
    return `${category} Error`;
  }
}
