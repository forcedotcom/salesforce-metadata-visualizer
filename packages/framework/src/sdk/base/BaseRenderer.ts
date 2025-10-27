/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import { ExternalDependencies, IMetadataRenderer, ViewMode } from '../contracts/IMetadataRenderer';
import { VisualizerActionConfig } from '../contracts/IMetadataVisualizer';
import { VisualizationContext } from '../types/VisualizationContext';
import { HTMLBuilder } from '../utils/htmlBuilder';
import { Logger } from '../utils/logger';
import * as path from 'path';

/**
 * Base class for metadata renderers
 * Provides common functionality for rendering HTML
 */
export abstract class BaseRenderer<TData> implements IMetadataRenderer<TData> {
  readonly logger: Logger;

  constructor(loggerPrefix: string) {
    this.logger = new Logger(loggerPrefix);
  }

  /**
   * Render the visualization
   * Implement this method in your renderer
   */
  async render(data: TData, context: VisualizationContext): Promise<string> {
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

  buildBodyHtml<TData>(data: TData, context: VisualizationContext): Promise<string> {
    throw new Error('Method not implemented.');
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

  getExternalDependencies(): ExternalDependencies {
    return {
      preconnects: [],
      scripts: [],
      stylesheets: [],
    } as ExternalDependencies;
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
