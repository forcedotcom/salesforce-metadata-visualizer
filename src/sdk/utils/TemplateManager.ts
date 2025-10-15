import * as Handlebars from 'handlebars';
import * as fs from 'fs';
import * as path from 'path';
import { Logger } from './logger';

/**
 * Template Manager
 * 
 * Manages Handlebars templates for rendering visualizations.
 * Handles template loading, caching, and compilation.
 */
export class TemplateManager {
  private logger: Logger;
  private templateCache: Map<string, HandlebarsTemplateDelegate> = new Map();
  private templateBasePath: string;

  constructor(templateBasePath?: string) {
    this.logger = new Logger('TemplateManager');
    // Default to templates directory in extension root
    // After webpack bundling into out/sdk/index.js, __dirname will be 'out/sdk'
    // So we need to go up one level to 'out', then into 'templates'
    this.templateBasePath = templateBasePath || path.join(__dirname, '..', 'templates');
    
    this.logger.debug(`TemplateManager initialized with base path: ${this.templateBasePath}`);
    this.logger.debug(`__dirname is: ${__dirname}`);
    
    if (!fs.existsSync(this.templateBasePath)) {
      this.logger.warn(`Template base path does not exist: ${this.templateBasePath}`);
      this.logger.warn(`This is OK if templates aren't being used yet`);
    }
  }

  /**
   * Register Handlebars helpers
   */
  registerHelpers() {
    // Helper: Check if value equals another value
    Handlebars.registerHelper('eq', function(a: any, b: any) {
      return a === b;
    });

    // Helper: Check if value is truthy
    Handlebars.registerHelper('if_truthy', function(this: any, value: any, options: any) {
      if (value) {
        return options.fn(this);
      } else {
        return options.inverse(this);
      }
    });

    // Helper: Format number with commas
    Handlebars.registerHelper('formatNumber', function(num: number) {
      return num.toLocaleString();
    });

    // Helper: Capitalize first letter
    Handlebars.registerHelper('capitalize', function(str: string) {
      if (!str) return '';
      return str.charAt(0).toUpperCase() + str.slice(1);
    });

    // Helper: JSON stringify
    Handlebars.registerHelper('json', function(context: any) {
      return JSON.stringify(context, null, 2);
    });

    // Helper: Escape HTML for safe rendering in attributes
    Handlebars.registerHelper('escapeAttr', function(str: string) {
      if (!str) return '';
      return str.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    });

    this.logger.debug('Handlebars helpers registered');
  }

  /**
   * Load and compile a template
   * @param templatePath - Path to template file relative to template base path
   * @returns Compiled Handlebars template
   */
  loadTemplate(templatePath: string): HandlebarsTemplateDelegate {
    // Check cache first
    if (this.templateCache.has(templatePath)) {
      this.logger.debug(`Using cached template: ${templatePath}`);
      return this.templateCache.get(templatePath)!;
    }

    try {
      const fullPath = path.join(this.templateBasePath, templatePath);
      this.logger.debug(`Loading template from: ${fullPath}`);

      if (!fs.existsSync(fullPath)) {
        throw new Error(`Template file not found: ${fullPath}`);
      }

      const templateSource = fs.readFileSync(fullPath, 'utf-8');
      const template = Handlebars.compile(templateSource);

      // Cache the compiled template
      this.templateCache.set(templatePath, template);
      this.logger.debug(`Template loaded and cached: ${templatePath}`);

      return template;
    } catch (error) {
      this.logger.error(`Failed to load template ${templatePath}:`, error);
      throw error;
    }
  }

  /**
   * Render a template with data
   * @param templatePath - Path to template file
   * @param data - Data to pass to template
   * @returns Rendered HTML string
   */
  render(templatePath: string, data: any): string {
    try {
      const template = this.loadTemplate(templatePath);
      const html = template(data);
      this.logger.debug(`Template rendered: ${templatePath}`);
      return html;
    } catch (error) {
      this.logger.error(`Failed to render template ${templatePath}:`, error);
      throw error;
    }
  }

  /**
   * Render inline template string
   * @param templateString - Handlebars template string
   * @param data - Data to pass to template
   * @returns Rendered HTML string
   */
  renderString(templateString: string, data: any): string {
    try {
      const template = Handlebars.compile(templateString);
      return template(data);
    } catch (error) {
      this.logger.error('Failed to render template string:', error);
      throw error;
    }
  }

  /**
   * Clear template cache
   */
  clearCache() {
    this.templateCache.clear();
    this.logger.info('Template cache cleared');
  }

  /**
   * Load CSS file
   * @param cssPath - Path to CSS file relative to template base path
   * @returns CSS content as string
   */
  loadStyles(cssPath: string): string {
    try {
      const fullPath = path.join(this.templateBasePath, cssPath);
      
      if (!fs.existsSync(fullPath)) {
        this.logger.warn(`CSS file not found: ${fullPath}`);
        return '';
      }

      const css = fs.readFileSync(fullPath, 'utf-8');
      this.logger.debug(`CSS loaded: ${cssPath}`);
      return css;
    } catch (error) {
      this.logger.error(`Failed to load CSS ${cssPath}:`, error);
      return '';
    }
  }

  /**
   * Load JavaScript file
   * @param jsPath - Path to JS file relative to template base path
   * @returns JS content as string
   */
  loadScript(jsPath: string): string {
    try {
      const fullPath = path.join(this.templateBasePath, jsPath);
      
      if (!fs.existsSync(fullPath)) {
        this.logger.warn(`JS file not found: ${fullPath}`);
        return '';
      }

      const js = fs.readFileSync(fullPath, 'utf-8');
      this.logger.debug(`JS loaded: ${jsPath}`);
      return js;
    } catch (error) {
      this.logger.error(`Failed to load JS ${jsPath}:`, error);
      return '';
    }
  }

  /**
   * Set template base path
   */
  setBasePath(basePath: string) {
    this.templateBasePath = basePath;
    this.clearCache(); // Clear cache when base path changes
    this.logger.info(`Template base path set to: ${basePath}`);
  }

  /**
   * Get template base path
   */
  getBasePath(): string {
    return this.templateBasePath;
  }
}

// Singleton instance
let templateManagerInstance: TemplateManager | null = null;

/**
 * Get singleton TemplateManager instance
 */
export function getTemplateManager(): TemplateManager {
  if (!templateManagerInstance) {
    templateManagerInstance = new TemplateManager();
    templateManagerInstance.registerHelpers();
  }
  return templateManagerInstance;
}

