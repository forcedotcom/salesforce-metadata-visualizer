/**
 * Copyright (c) 2025, Salesforce, Inc.
 * All rights reserved.
 * Licensed under the MIT License.
 **/
import { IMetadataRenderer, ViewMode } from '../contracts/IMetadataRenderer';
import { VisualizerActionConfig } from '../contracts/IMetadataVisualizer';
import { VisualizationContext, RenderOptions } from '../types/VisualizationContext';
import { HTMLBuilder } from '../utils/htmlBuilder';
import { Logger } from '../utils/logger';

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
  abstract render(
    data: TData,
    context: VisualizationContext,
    options?: RenderOptions
  ): Promise<string>;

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

  /**
   * Get CSS styles
   * Override this method to provide custom styles
   */
  getStyles(): string {
    return '';
  }

  /**
   * Get JavaScript
   * Override this method to provide custom scripts
   */
  getScripts(): string {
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
          ${styles || this.getStyles()}
        </style>
      </head>
      <body>
        ${content}
        <script>
          const vscode = acquireVsCodeApi();
          ${scripts || this.getScripts()}
        </script>
      </body>
      </html>
    `;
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
