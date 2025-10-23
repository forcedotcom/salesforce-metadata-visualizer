/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import { ExternalDependencies, IMetadataRenderer, ViewMode } from '../contracts/IMetadataRenderer';
import { VisualizerActionConfig } from '../contracts/IMetadataVisualizer';
import { VisualizationContext, RenderOptions } from '../types/VisualizationContext';
import { HTMLBuilder } from '../utils/htmlBuilder';
import { Logger } from '../utils/logger';
import * as path from 'path';

/**
 * Base class for metadata renderers
 * Provides common functionality for rendering HTML
 */
export abstract class BaseRenderer<TData> implements IMetadataRenderer<TData> {
  protected logger: Logger;

  constructor(loggerPrefix: string) {
    this.logger = new Logger(loggerPrefix);
  }

  /**
   * Render the visualization
   * Implement this method in your renderer
   */
  async render(
    data: TData,
    context: VisualizationContext,
    options?: RenderOptions
  ): Promise<string> {
    const fileName = path.basename(context.filePath);

    const bodyContent = await this.buildBodyHtml(data, context);

    if (bodyContent.trim() === '') {
      throw new Error('Empty body content');
    }

    // Get external dependencies
    const deps = this.getExternalDependencies();

    // Format preconnects
    const preconnectLinks = deps.preconnects
      .map(
        (pc) => `<link rel="preconnect" href="${pc.href}"${pc.crossorigin ? ' crossorigin' : ''}>`
      )
      .join('\n    ');

    // Format stylesheets
    const stylesheetLinks = deps.stylesheets
      .map((href) => `<link href="${href}" rel="stylesheet">`)
      .join('\n    ');

    // Format scripts
    const scriptTags = deps.scripts.map((src) => `<script src="${src}"></script>`).join('\n    ');

    const styles = this.buildStyles();

    const script = this.buildScripts();

    return Promise.resolve(
      `<!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${escapeHtml(fileName)}</title>
            ${preconnectLinks}
            ${stylesheetLinks}
            ${scriptTags}
            <style>
              ${styles}
            </style>
        </head>
        <body>
          ${bodyContent}
          <script>
            ${script}
          </script>
        </body>
        </html>`
    );
  }

  /**
   * Get available view modes
   * Override this method if your visualizer supports multiple views
   */
  getViewModes(): ViewMode[] {
    return [];
  }

  /**
   * Render a specific view mode
   * Override this method if your visualizer supports multiple views
   */
  async renderViewMode(
    mode: string,
    data: TData,
    context: VisualizationContext,
    options?: RenderOptions
  ): Promise<string> {
    return this.render(data, context, options);
  }

  buildBodyHtml(data: TData, context: VisualizationContext): Promise<string> {
    return Promise.resolve('');
  }

  /**
   * Get CSS styles
   * Override this method to provide custom styles
   */
  buildStyles(): string {
    return '';
  }

  /**
   * Get JavaScript
   * Override this method to provide custom scripts
   */
  buildScripts(): string {
    return '';
  }

  /**
   * Create HTML builder
   */
  protected createBuilder(): HTMLBuilder {
    return new HTMLBuilder();
  }

  /**
   * Wrap content in standard HTML structure
   */
  protected wrapInHtml(content: string, styles?: string, scripts?: string): string {
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          ${this.getDefaultStyles()}
          ${styles || this.buildStyles()}
        </style>
      </head>
      <body>
        ${content}
        <script>
          const vscode = acquireVsCodeApi();
          ${scripts || this.buildScripts()}
        </script>
      </body>
      </html>
    `;
  }

  getExternalDependencies(): ExternalDependencies {
    return {
      preconnects: [],
      scripts: [],
      stylesheets: [],
    } as ExternalDependencies;
  }

  /**
   * Get default styles
   */
  protected getDefaultStyles(): string {
    return `
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }
      
      body {
        font-family: var(--vscode-font-family);
        font-size: var(--vscode-font-size);
        color: var(--vscode-foreground);
        background-color: var(--vscode-editor-background);
        padding: 20px;
      }
      
      .container {
        max-width: 100%;
        margin: 0 auto;
      }
      
      .card {
        background-color: var(--vscode-editor-background);
        border: 1px solid var(--vscode-panel-border);
        border-radius: 4px;
        margin-bottom: 16px;
        padding: 16px;
      }
      
      .card-header {
        font-weight: bold;
        font-size: 1.2em;
        margin-bottom: 12px;
        color: var(--vscode-foreground);
      }
      
      .card-body {
        color: var(--vscode-foreground);
      }
    `;
  }

  /**
   * Get actions configuration
   * Override this method to provide custom actions
   * @returns Empty action configuration by default
   */
  getActions(data: TData, context: VisualizationContext): VisualizerActionConfig {
    return {
      headerActions: [],
      footerActions: [],
    };
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
