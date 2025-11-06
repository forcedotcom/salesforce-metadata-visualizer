/**
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

/**
 * HTML builder utility for creating visualizations
 **/

export class HTMLBuilder {
  private html: string[] = [];

  /**
   * Append raw content
   */
  append(content: string): this {
    this.html.push(content);
    return this;
  }

  /**
   * Append an HTML element
   */
  appendElement(tag: string, content: string, attributes?: Record<string, string>): this {
    const attrs = attributes
      ? ' ' +
        Object.entries(attributes)
          .map(([k, v]) => `${k}="${this.escapeHtml(v)}"`)
          .join(' ')
      : '';
    this.html.push(`<${tag}${attrs}>${content}</${tag}>`);
    return this;
  }

  /**
   * Append a div element
   */
  appendDiv(content: string, className?: string): this {
    return this.appendElement('div', content, className ? { class: className } : undefined);
  }

  /**
   * Append a paragraph element
   */
  appendParagraph(content: string, className?: string): this {
    return this.appendElement('p', content, className ? { class: className } : undefined);
  }

  /**
   * Append a heading element
   */
  appendHeading(level: 1 | 2 | 3 | 4 | 5 | 6, content: string, className?: string): this {
    return this.appendElement(`h${level}`, content, className ? { class: className } : undefined);
  }

  /**
   * Build and return the final HTML
   */
  build(): string {
    return this.html.join('\n');
  }

  /**
   * Clear the builder
   */
  clear(): this {
    this.html = [];
    return this;
  }

  /**
   * Escape HTML special characters
   */
  private escapeHtml(text: string): string {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;',
    };
    return text.replace(/[&<>"']/g, (m) => map[m]);
  }

  /**
   * Template literal helper
   */
  static template(strings: TemplateStringsArray, ...values: any[]): string {
    return strings.reduce((result, str, i) => result + str + (values[i] || ''), '');
  }

  /**
   * Wrap content in a standard container
   */
  static wrapInContainer(content: string, className?: string): string {
    return `<div class="container${className ? ' ' + className : ''}">${content}</div>`;
  }

  /**
   * Create a card component
   */
  static createCard(title: string, content: string, className?: string): string {
    return `
      <div class="card${className ? ' ' + className : ''}">
        <div class="card-header">${title}</div>
        <div class="card-body">${content}</div>
      </div>
    `;
  }
}
