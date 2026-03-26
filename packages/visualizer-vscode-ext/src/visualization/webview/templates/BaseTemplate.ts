/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import { HtmlUtils } from '../utils/HtmlUtils';
// Inlined at build time via webpack asset/source
import baseStyles from './styles/base.css';

export interface TemplateAction {
  label: string;
  icon?: string;
  type: 'primary' | 'secondary';
  onClick: string;
  ariaLabel?: string;
}

export interface TemplateIllustration {
  type: 'svg' | 'spinner' | 'none';
  content: string;
  width?: string;
  height?: string;
}

export interface TemplateHeading {
  text: string;
  icon?: string;
  color?: string;
  className?: string;
}

export interface TemplateContent {
  type: 'simple' | 'structured';
  message?: string;
  customHtml?: string;
}

export interface TemplateConfig {
  title: string;
  illustration: TemplateIllustration;
  heading: TemplateHeading;
  content: TemplateContent;
  actions?: TemplateAction[];
  scripts?: string;
  containerMaxWidth?: string;
}

/**
 * Base template system for generating consistent HTML templates
 * Follows structure: Illustration > Heading > Content > Actions
 * Header bar is applied by the extension via layout, not here.
 */
export class BaseTemplate {
  /**
   * Allowed action names that can be invoked via data-action attributes.
   * This allowlist prevents accidental invocation of built-in window functions.
   */
  private static readonly ALLOWED_ACTIONS: ReadonlyArray<string> = [
    'copyError',
    'retryVisualization',
  ];

  /**
   * Generate complete HTML template from configuration
   */
  public static generate(config: TemplateConfig): string {
    const bodyContent = `
        <div class="container" role="main">
          ${this.renderIllustration(config.illustration)}
          ${this.renderHeading(config.heading)}
          ${this.renderContent(config.content)}
          ${config.actions ? this.renderActions(config.actions) : ''}
        </div>`;

    const customScripts = config.scripts ? `<script>${config.scripts}</script>` : '';
    const actionScript = config.actions ? `<script>${this.getActionScript()}</script>` : '';

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${HtmlUtils.escapeHtml(config.title)}</title>
        <style>
          :root { --template-container-max-width: ${config.containerMaxWidth || '640px'}; }
          ${baseStyles}
        </style>
      </head>
      <body>
        ${bodyContent}

        ${customScripts}
        ${actionScript}
      </body>
      </html>
    `;
  }

  /**
   * Render illustration section
   */
  private static renderIllustration(illustration: TemplateIllustration): string {
    if (illustration.type === 'none') {
      return '';
    }

    if (illustration.type === 'spinner') {
      return `
        <div class="illustration-container">
          <div class="spinner" aria-label="Loading"></div>
        </div>
      `;
    }

    return `
      <div class="illustration-container">
        ${illustration.content}
      </div>
    `;
  }

  /**
   * Render heading section
   */
  private static renderHeading(heading: TemplateHeading): string {
    const colorStyle = heading.color ? `color: ${heading.color};` : '';
    const className = heading.className || 'title';

    return `
      <div class="${className}" role="alert" aria-live="assertive" style="${colorStyle}">
        ${heading.icon || ''}
        <span>${HtmlUtils.escapeHtml(heading.text)}</span>
      </div>
    `;
  }

  /**
   * Render content section
   */
  private static renderContent(content: TemplateContent): string {
    if (content.customHtml) {
      return content.customHtml;
    }

    if (content.type === 'simple') {
      return content.message
        ? `<div class="subtitle">${HtmlUtils.escapeHtml(content.message)}</div>`
        : '';
    }

    return '';
  }

  /**
   * Render footer actions
   */
  private static renderActions(actions: TemplateAction[]): string {
    const buttons = actions
      .map((action) => {
        if (!BaseTemplate.ALLOWED_ACTIONS.includes(action.onClick)) {
          console.warn(`[BaseTemplate] Unknown action "${action.onClick}" not in allowlist`);
        }
        const icon = action.icon || '';
        const ariaLabel = action.ariaLabel || action.label;
        return `
          <button class="btn btn-${action.type}" data-action="${HtmlUtils.escapeHtml(action.onClick)}" aria-label="${HtmlUtils.escapeHtml(ariaLabel)}">
            ${icon}
            ${HtmlUtils.escapeHtml(action.label)}
          </button>
        `;
      })
      .join('\n');

    return `
      <div class="actions">
        ${buttons}
      </div>
    `;
  }

  /**
   * Generate script to attach event listeners to action buttons
   */
  private static getActionScript(): string {
    const allowedJson = JSON.stringify(BaseTemplate.ALLOWED_ACTIONS);
    return `
      (function() {
        var allowedActions = ${allowedJson};
        document.addEventListener('DOMContentLoaded', function() {
          var buttons = document.querySelectorAll('[data-action]');
          buttons.forEach(function(button) {
            button.addEventListener('click', function() {
              var actionName = this.getAttribute('data-action');
              if (!actionName || allowedActions.indexOf(actionName) === -1) {
                console.warn('[BaseTemplate] Action not allowed:', actionName);
                return;
              }
              if (typeof window[actionName] === 'function') {
                window[actionName]();
              } else {
                console.warn('[BaseTemplate] Action function not found:', actionName);
              }
            });
          });
        });
      })();
    `;
  }
}
