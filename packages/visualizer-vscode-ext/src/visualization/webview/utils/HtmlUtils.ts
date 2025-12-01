/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the BSD 3-Clause license.
 * For full license text, see LICENSE.txt file in the repo root or https://opensource.org/licenses/BSD-3-Clause
 **/

import * as fs from 'fs';
import * as path from 'path';

/**
 * HTML utility functions for webview content
 */
export class HtmlUtils {
  private static designSystemCSS: string | null = null;

  /**
   * Escape HTML special characters to prevent XSS
   */
  public static escapeHtml(text: string): string {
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
   * Get VS Code CSS variables for consistent theming
   */
  public static getVSCodeCssVariables(): string {
    return `
      --vscode-editor-background
      --vscode-editor-foreground
      --vscode-font-family
      --vscode-button-background
      --vscode-errorForeground
    `;
  }

  /**
   * Load design system CSS from framework package
   */
  private static loadDesignSystemCSS(): string {
    if (this.designSystemCSS === null) {
      try {
        // Path to design system CSS in framework package
        const frameworkPath = path.join(
          __dirname,
          '..',
          '..',
          '..',
          '..',
          'framework',
          'src',
          'design-system'
        );

        // Load all CSS files
        const tokensPath = path.join(frameworkPath, 'tokens.css');
        const utilitiesPath = path.join(frameworkPath, 'utilities.css');
        const componentsPath = path.join(frameworkPath, 'components.css');

        const tokens = fs.readFileSync(tokensPath, 'utf8');
        const utilities = fs.readFileSync(utilitiesPath, 'utf8');
        const components = fs.readFileSync(componentsPath, 'utf8');

        // Combine all CSS
        this.designSystemCSS = `${tokens}\n\n${utilities}\n\n${components}`;
      } catch (error) {
        console.error('Failed to load design system CSS:', error);
        this.designSystemCSS = '/* Design system CSS failed to load */';
      }
    }
    return this.designSystemCSS;
  }

  /**
   * Inject design system CSS into HTML content
   * Automatically adds the design system styles to any HTML document
   */
  public static injectDesignSystem(html: string): string {
    const designSystemCSS = this.loadDesignSystemCSS();

    // Look for existing <style> tag in head and append, or create new one
    const styleTagRegex = /<style[^>]*>([\s\S]*?)<\/style>/i;
    const headEndRegex = /<\/head>/i;

    if (styleTagRegex.test(html)) {
      // Append to existing style tag
      return html.replace(styleTagRegex, (match, existingStyles) => {
        return `<style>${existingStyles}\n\n/* === Design System CSS === */\n${designSystemCSS}</style>`;
      });
    } else if (headEndRegex.test(html)) {
      // Insert new style tag before closing head
      return html.replace(
        headEndRegex,
        `    <style>\n/* === Design System CSS === */\n${designSystemCSS}\n    </style>\n  </head>`
      );
    } else {
      // If no head section found, prepend to body (fallback)
      return html.replace(/<body[^>]*>/i, (match) => {
        return `${match}\n    <style>\n/* === Design System CSS === */\n${designSystemCSS}\n    </style>`;
      });
    }
  }

  /**
   * Create a complete HTML document with design system included
   */
  public static createDocument(
    title: string,
    content: string,
    additionalCSS?: string,
    additionalJS?: string
  ): string {
    const designSystemCSS = this.loadDesignSystemCSS();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${this.escapeHtml(title)}</title>
  <style>
/* === Design System CSS === */
${designSystemCSS}
${additionalCSS ? `\n/* === Additional CSS === */\n${additionalCSS}` : ''}
  </style>
</head>
<body class="viz-base">
  ${content}
  ${additionalJS ? `<script>\n${additionalJS}\n</script>` : ''}
</body>
</html>`;
  }

  /**
   * Generate CSS-in-JS string for dynamic injection
   */
  public static getDesignSystemCSSAsJavaScript(): string {
    const designSystemCSS = this.loadDesignSystemCSS();
    const escapedCSS = designSystemCSS
      .replace(/\\/g, '\\\\')
      .replace(/`/g, '\\`')
      .replace(/\$/g, '\\$');

    return `
(function() {
  if (!document.getElementById('viz-design-system')) {
    const style = document.createElement('style');
    style.id = 'viz-design-system';
    style.textContent = \`${escapedCSS}\`;
    document.head.appendChild(style);

    // Add design system class to body
    document.body.classList.add('viz-base');
  }
})();
    `.trim();
  }
}
