import { IMetadataRenderer, ViewMode } from '../contracts/IMetadataRenderer';
import { VisualizationContext, RenderOptions } from '../types/VisualizationContext';
import { HTMLBuilder } from '../utils/htmlBuilder';
import { Logger } from '../utils/logger';
import { getTemplateManager, TemplateManager } from '../utils/TemplateManager';

/**
 * Base class for metadata renderers
 * Provides common functionality for rendering HTML with template support
 */
export abstract class BaseRenderer<TData> implements IMetadataRenderer<TData> {
  protected logger: Logger;
  private _templateManager?: TemplateManager;

  constructor(loggerPrefix: string) {
    this.logger = new Logger(loggerPrefix);
    // Don't create TemplateManager immediately - lazy load it when needed
  }

  /**
   * Get template manager (lazy initialization)
   */
  protected get templateManager(): TemplateManager {
    if (!this._templateManager) {
      this._templateManager = getTemplateManager();
    }
    return this._templateManager;
  }

  /**
   * Render the visualization
   * Implement this method in your renderer
   */
  abstract render(data: TData, context: VisualizationContext, options?: RenderOptions): Promise<string>;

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
   * Wrap content in standard HTML structure using templates
   * 
   * This method now uses Handlebars templates for clean, maintainable HTML.
   * Visualizers only need to provide their content, styles, and scripts.
   */
  protected wrapInHtml(
    content: string, 
    styles?: string, 
    scripts?: string,
    options?: {
      title?: string;
      externalStyles?: string[];
      externalScripts?: string[];
    }
  ): string {
    try {
      // Load base styles and scripts
      const baseStyles = this.templateManager.loadStyles('base/styles/base.css');
      const baseScripts = this.templateManager.loadScript('base/scripts/base.js');

      // Prepare template data
      const templateData = {
        title: options?.title || 'Salesforce Metadata Visualizer',
        cspContent: this.getCSPContent(),
        content: content,
        baseStyles: baseStyles,
        customStyles: styles || this.getStyles(),
        baseScripts: baseScripts,
        customScripts: scripts || this.getScripts(),
        externalStyles: options?.externalStyles || [],
        externalScripts: options?.externalScripts || []
      };

      // Render using template
      return this.templateManager.render('base/layout.hbs', templateData);
    } catch (error) {
      this.logger.error('Failed to wrap content in HTML using templates:', error);
      // Fallback to legacy method if templates fail
      return this.wrapInHtmlLegacy(content, styles, scripts);
    }
  }

  /**
   * Legacy HTML wrapper (fallback)
   * Used if template system fails
   */
  private wrapInHtmlLegacy(content: string, styles?: string, scripts?: string): string {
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
   * Get Content Security Policy content
   */
  protected getCSPContent(): string {
    return "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src https: data:;";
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
}

