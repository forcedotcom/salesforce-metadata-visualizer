import { SalesforceFlexipage } from '../parser/FlexipageParser';
import * as fs from 'fs';
import * as path from 'path';

interface TemplateConfigV2 {
  templates: Array<{
    templateName: string;
    regions: Array<{
      name: string;
      defaultWidth: string | null; // LARGE, MEDIUM, SMALL, or null
      formFactors: any[];
    }>;
    supportedFormFactors: string[];
    cssGrid: {
      [formFactor: string]: {
        'grid-template-columns': string;
        'grid-template-rows': string;
        'grid-template-areas': string;
      };
    };
  }>;
}

type FormFactor = 'Large' | 'Medium' | 'MediumLandscape' | 'Small';

export class FlexipagePreviewGenerator {
  private templateConfig: TemplateConfigV2 | null = null;

  constructor() {
    this.loadTemplateConfig();
  }

  /**
   * Load template configuration from JSON file
   */
  private loadTemplateConfig(): void {
    try {
      const configPath = path.join(__dirname, 'assets', 'flexipage-templates-config-v2.json');
      const configContent = fs.readFileSync(configPath, 'utf-8');
      this.templateConfig = JSON.parse(configContent);
    } catch (error) {
      console.error('Failed to load template config:', error);
      this.templateConfig = null;
    }
  }

  /**
   * Get template configuration for a specific template name
   */
  private getTemplateInfo(templateName: string): TemplateConfigV2['templates'][number] | null {
    if (!this.templateConfig || !this.templateConfig.templates) {
      return null;
    }
    return this.templateConfig.templates.find(t => t.templateName === templateName) || null;
  }

  /**
   * Get CSS Grid styles for a specific form factor
   */
  private getGridStyles(
    templateInfo: TemplateConfigV2['templates'][number] | null,
    formFactor: FormFactor
  ): string {
    if (!templateInfo || !templateInfo.cssGrid) {
      return '';
    }

    const gridConfig = templateInfo.cssGrid[formFactor];
    if (!gridConfig) {
      return '';
    }

    return `
      display: grid;
      grid-template-columns: ${gridConfig['grid-template-columns']};
      grid-template-rows: ${gridConfig['grid-template-rows']};
      grid-template-areas: ${gridConfig['grid-template-areas']};
      gap: 16px;
    `;
  }

  /**
   * Get the grid area name for a region
   */
  private getGridArea(regionName: string): string {
    return regionName;
  }

  /**
   * Validate regions against template configuration
   */
  private validateRegions(
    flexi: SalesforceFlexipage,
    templateInfo: TemplateConfigV2['templates'][number] | null
  ): string[] {
    const warnings: string[] = [];

    if (!templateInfo) {
      warnings.push('Template configuration not found. Using default layout.');
      return warnings;
    }

    // Get valid region names from template
    const validRegionNames = templateInfo.regions.map(r => r.name);
    
    // Check each region in the FlexiPage
    flexi.regions.forEach(region => {
      if (!validRegionNames.includes(region.name)) {
        warnings.push(
          `Region "${region.name}" is not defined in template "${templateInfo.templateName}". ` +
          `Valid regions: ${validRegionNames.join(', ')}`
        );
      }
    });

    // Check for missing required regions (optional - could be too strict)
    // Commented out as regions might be intentionally empty
    /*
    validRegionNames.forEach(validName => {
      const found = flexi.regions.find(r => r.name === validName);
      if (!found) {
        warnings.push(`Template expects region "${validName}" but it's not present in the FlexiPage`);
      }
    });
    */

    return warnings;
  }

  public generateHTML(flexi: SalesforceFlexipage, fileName: string, filePath?: string): string {
    // Get template configuration
    const templateName = (flexi.metadata as any).template?.name || '';
    const templateInfo = this.getTemplateInfo(templateName);
    
    // Determine supported form factors based on template config
    let supportedFormFactors = templateInfo?.supportedFormFactors || ['Large'];
    
    // Add additional form factors if the template has cssGrid for them
    if (templateInfo?.cssGrid) {
      const allFormFactors: FormFactor[] = [];
      const gridFormFactors = Object.keys(templateInfo.cssGrid);
      
      // Maintain order: Large, MediumLandscape, Medium, Small
      if (gridFormFactors.includes('Large')) allFormFactors.push('Large');
      if (gridFormFactors.includes('MediumLandscape')) allFormFactors.push('MediumLandscape');
      if (gridFormFactors.includes('Medium')) allFormFactors.push('Medium');
      if (gridFormFactors.includes('Small')) allFormFactors.push('Small');
      
      if (allFormFactors.length > 0) {
        supportedFormFactors = allFormFactors;
      }
    }

    // Validate regions against template
    const validationWarnings = this.validateRegions(flexi, templateInfo);

    // Generate regions HTML with dynamic rendering based on form factor
    const regionsHTML = this.generateRegionsHTML(flexi, templateInfo);

    const objectBadge = (flexi.metadata as any).sobjectType ? `
      <div class="meta-item"><span class="label">Object</span><span class="value">${this.escapeHtml((flexi.metadata as any).sobjectType)}</span></div>
    ` : '';

    const templateBadge = templateName ? `
      <div class="meta-item"><span class="label">Template</span><span class="value">${this.escapeHtml(templateName)}</span></div>
    ` : '';

    // Generate validation warnings HTML
    const validationHTML = validationWarnings.length > 0 ? `
      <div class="validation-warnings">
        <div class="warning-header">⚠️ Template Validation Warnings</div>
        ${validationWarnings.map(w => `<div class="warning-item">${this.escapeHtml(w)}</div>`).join('')}
      </div>
    ` : '';

    // SVG icons for each device type
    const deviceIcons: { [key: string]: string } = {
      'Large': `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="2" y="3" width="20" height="14" rx="2"/>
        <line x1="8" y1="21" x2="16" y2="21"/>
        <line x1="12" y1="17" x2="12" y2="21"/>
      </svg>`,
      'MediumLandscape': `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="2" y="5" width="20" height="14" rx="2"/>
      </svg>`,
      'Medium': `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="5" y="2" width="14" height="20" rx="2"/>
        <line x1="9" y1="18" x2="15" y2="18"/>
      </svg>`,
      'Small': `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="7" y="2" width="10" height="20" rx="2"/>
        <line x1="10" y1="18" x2="14" y2="18"/>
      </svg>`
    };

    // Generate form factor buttons with updated icons and labels
    const formFactorButtons = supportedFormFactors.map(ff => {
      let label = 'Desktop';
      
      if (ff === 'Large') {
        label = 'Desktop';
      } else if (ff === 'MediumLandscape') {
        label = 'Tablet Landscape';
      } else if (ff === 'Medium') {
        label = 'Tablet';
      } else if (ff === 'Small') {
        label = 'Mobile';
      }
      
      return `
        <button class="form-factor-btn" data-form-factor="${ff}" title="${label}">
          <span class="icon">${deviceIcons[ff]}</span>
          <span class="label">${label}</span>
        </button>
      `;
    }).join('');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>FlexiPage - ${this.escapeHtml(fileName)}</title>
  ${this.generateStyles()}
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="title-row">
        <div class="title"><div class="icon">🧩</div>${this.escapeHtml((flexi.metadata as any).masterLabel || flexi.metadata.label)}</div>
        <div class="header-controls">
          <div class="mode-toggle">
            <button class="mode-btn active" id="view-mode-btn" title="View Mode">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                <circle cx="12" cy="12" r="3"></circle>
              </svg>
              View
            </button>
            <button class="mode-btn" id="edit-mode-btn" title="Edit Mode">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
              </svg>
              Edit
            </button>
          </div>
        <div class="form-factor-controls">
          ${formFactorButtons}
          </div>
        </div>
      </div>
      <div class="subtitle">${this.escapeHtml(fileName)}</div>
      <div class="meta">
        <div class="meta-item"><span class="label">Type</span><span class="value">${this.escapeHtml(flexi.metadata.type)}</span></div>
        ${objectBadge}
        ${templateBadge}
        <div class="meta-item"><span class="label">API</span><span class="value">${this.escapeHtml(flexi.metadata.apiVersion)}</span></div>
        <div class="meta-item"><span class="label">Regions</span><span class="value">${flexi.regions.length}</span></div>
        <div class="meta-item"><span class="label">Components</span><span class="value">${flexi.regions.reduce((n, r) => n + (r.componentInstances ? r.componentInstances.length : 0) + (r.itemInstances ? r.itemInstances.filter(i => (i as any).componentInstance).length : 0), 0)}</span></div>
      </div>
      <div class="edit-toolbar" id="edit-toolbar" style="display: none;">
        <div class="toolbar-message">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="16" x2="12" y2="12"></line>
            <line x1="12" y1="8" x2="12.01" y2="8"></line>
          </svg>
          <span id="edit-status">Drag components between regions to reorganize your layout</span>
        </div>
        <div class="toolbar-actions">
          <button class="toolbar-btn" id="save-changes-btn" disabled title="Save Changes">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
              <polyline points="17 21 17 13 7 13 7 21"></polyline>
              <polyline points="7 3 7 8 15 8"></polyline>
            </svg>
            Save Changes
          </button>
          <button class="toolbar-btn secondary" id="discard-changes-btn" disabled title="Discard Changes">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
            Discard
          </button>
        </div>
      </div>
    </div>

    ${validationHTML}

    <div class="viewport-container">
      <div class="viewport-wrapper" id="viewport-wrapper">
        <div class="zoom-controls">
          <button class="zoom-btn" id="zoom-in" title="Zoom In">+</button>
          <div class="zoom-level" id="zoom-level">100%</div>
          <button class="zoom-btn" id="zoom-out" title="Zoom Out">−</button>
          <button class="zoom-btn" id="zoom-reset" title="Reset Zoom" style="font-size: 14px;">⟲</button>
        </div>
        <div id="viewport-frame" class="viewport-frame">
          <div class="regions-container">
            ${regionsHTML || '<div class="empty">No regions found in this FlexiPage</div>'}
          </div>
        </div>
      </div>
    </div>
  </div>

  ${this.generateScript(supportedFormFactors, templateInfo, filePath)}
</body>
</html>`;
  }

  /**
   * Generate regions HTML with template-aware layout using CSS Grid
   */
  private generateRegionsHTML(
    flexi: SalesforceFlexipage,
    templateInfo: TemplateConfigV2['templates'][number] | null
  ): string {
    return flexi.regions.map(region => {
      const comps = (region.componentInstances || []).map(comp => this.generateComponentHTML(comp, region.name)).join('');
      const itemInst = (region.itemInstances || []).map(ii => this.generateItemInstanceHTML(ii, region.name)).join('');

      // Get grid area for this region
      const gridArea = this.getGridArea(region.name);
      
      // Combine componentInstances and itemInstances - both should be in the components container
      const allComponents = comps + itemInst;

      return `
        <section class="region" data-region-name="${this.escapeHtml(region.name)}" data-grid-area="${gridArea}" style="grid-area: ${gridArea};">
          <div class="region-title">
            ${this.escapeHtml(region.name)}
            ${region.type ? ` <span class="region-type">(${this.escapeHtml(region.type)})</span>` : ''}
          </div>
          ${region.mode ? `<div class="region-sub">Mode: ${this.escapeHtml(region.mode)}</div>` : ''}
          <div class="components" data-region-name="${this.escapeHtml(region.name)}">${allComponents || '<div class="empty">No component instances in this region</div>'}</div>
        </section>
      `;
    }).join('');
  }

  /**
   * Generate HTML for a single component
   */
  private generateComponentHTML(comp: any, regionName?: string): string {
    const props = (comp.componentInstanceProperties || []).map((p: any) => `
        <div class="prop"><span class="k">${this.escapeHtml(p.name)}${p.type ? ` <span class="type">(${this.escapeHtml(p.type)})</span>` : ''}</span><span class="v">${this.escapeHtml(p.value)}</span></div>
    `).join('');
    
    const vis = comp.visibility && comp.visibility.conditions && comp.visibility.conditions.length > 0 ? `
        <div class="visibility">
          <div class="vis-title">Visibility</div>
          ${comp.visibility.conditionLogic ? `<div class="logic">${this.escapeHtml(comp.visibility.conditionLogic)}</div>` : ''}
          ${comp.visibility.conditions.map((c: any) => `<div class="cond">${this.escapeHtml(c.leftValue || '')} <span class="op">${this.escapeHtml(c.operator || '')}</span> ${this.escapeHtml(c.rightValue || '')}</div>`).join('')}
        </div>
    ` : '';
    
    const componentId = comp.componentName || comp.identifier || 'unknown';
    
    return `
      <div class="component" draggable="false" 
           data-component-id="${this.escapeHtml(componentId)}" 
           data-component-name="${this.escapeHtml(comp.componentName || '')}"
           data-region="${regionName ? this.escapeHtml(regionName) : ''}">
        <div class="component-header">
          <div class="component-name">${this.escapeHtml(comp.componentName || comp.identifier)}</div>
          ${comp.identifier ? `<div class="component-type">${this.escapeHtml(comp.identifier)}</div>` : ''}
        </div>
        <div class="properties">${props || '<div class="prop empty">No properties</div>'}</div>
        ${vis}
      </div>
    `;
  }

  /**
   * Generate HTML for an item instance
   */
  private generateItemInstanceHTML(ii: any, regionName?: string): string {
    const field = ii.fieldInstance;
    const comp = ii.componentInstance;
    
    // If there's only a componentInstance (no fieldInstance), render it as a regular component
    if (comp && !field) {
      return this.generateComponentHTML(comp, regionName);
    }
    
    // Otherwise, render as item instance with both field and component
    const fieldProps = (field?.fieldInstanceProperties || []).map((p: any) => `
        <div class="prop"><span class="k">${this.escapeHtml(p.name)}</span><span class="v">${this.escapeHtml(p.value)}</span></div>
    `).join('');
    
    const compHtml = comp ? this.generateComponentHTML(comp, regionName) : '';
    
    return `
      <div class="item-instance">
        <div class="item-title">Item Instance</div>
        ${field ? `<div class="field-block"><div class="field-title">Field: ${this.escapeHtml(field.fieldItem || '')}</div>${fieldProps || '<div class="prop empty">No field properties</div>'}</div>` : ''}
        ${compHtml}
      </div>
    `;
  }

  /**
   * Generate CSS styles
   */
  private generateStyles(): string {
    return `<style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; height: 100%; overflow-x: hidden; }
    body {
      font-family: 'Salesforce Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
      background: #f3f3f3;
      color: #181818;
    }
    .container { overflow: hidden;}
    .header {
      display: flex; flex-direction: column; gap: 12px; margin-bottom: 20px;
      padding: 20px 24px; border: 1px solid #dddbda; border-radius: 4px;
      background: #ffffff; box-shadow: 0 2px 4px rgba(0, 0, 0, 0.07);
    }
    .title-row { 
      display: flex; justify-content: space-between; align-items: center; 
      gap: 16px; flex-wrap: wrap;
    }
    .title { 
      display: flex; align-items: center; gap: 12px; 
      font-size: 20px; font-weight: 700; color: #181818; 
      flex: 1; min-width: 250px;
    }
    .icon { 
      width: 36px; height: 36px; border-radius: 4px; 
      display: flex; align-items: center; justify-content: center; 
      color: #ffffff; font-size: 20px;
    }
    .header-controls { 
      display: flex; gap: 16px; align-items: center; 
      flex-wrap: wrap; justify-content: flex-end;
    }
    .subtitle { color: #706e6b; font-size: 13px; margin-bottom: 4px; }
    .meta { 
      display: flex; flex-wrap: wrap; gap: 10px; 
      padding-top: 8px; border-top: 1px solid #ecebea;
    }
    .meta-item { 
      display: flex; gap: 8px; align-items: center; 
      background: #fafaf9; border: 1px solid #e5e5e5; 
      border-radius: 4px; padding: 7px 12px;
      transition: all 0.15s ease;
    }
    .meta-item:hover {
      background: #f3f3f3; border-color: #dddbda;
    }
    .label { 
      color: #706e6b; font-size: 10px; 
      text-transform: uppercase; letter-spacing: 0.5px; 
      font-weight: 600;
    }
    .value { 
      color: #181818; font-size: 13px; font-weight: 700; 
      overflow: hidden; text-overflow: ellipsis; max-width: 40vh; 
    }
    
    /* Mode Toggle */
    .mode-toggle {
      display: flex; gap: 2px; background: #f3f3f3;
      border: 1px solid #dddbda; border-radius: 6px; padding: 3px;
      box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.05);
    }
    .mode-btn {
      display: flex; align-items: center; gap: 6px; padding: 8px 14px;
      background: transparent; border: none; border-radius: 4px;
      color: #706e6b; cursor: pointer; transition: all 0.15s ease;
      font-size: 12px; font-weight: 600; white-space: nowrap;
    }
    .mode-btn svg { display: block; flex-shrink: 0; }
    .mode-btn:hover { background: #e5e5e5; color: #181818; }
    .mode-btn.active {
      background: #ffffff; color: #0176d3;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12), 0 1px 2px rgba(0, 0, 0, 0.08);
    }
    
    /* Form Factor Controls */
    .form-factor-controls { 
      display: flex; gap: 6px; 
      padding: 3px; background: #f3f3f3; 
      border: 1px solid #dddbda; border-radius: 6px;
      box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.05);
    }
    .form-factor-btn {
      display: flex; align-items: center; gap: 6px; padding: 8px 12px;
      background: transparent; border: none;
      border-radius: 4px; color: #706e6b; cursor: pointer;
      transition: all 0.15s ease; font-size: 12px; font-weight: 600;
      white-space: nowrap;
    }
    .form-factor-btn:hover {
      background: #e5e5e5; color: #181818;
    }
    .form-factor-btn.active {
      background: #0176d3; color: #ffffff;
      box-shadow: 0 1px 3px rgba(1, 118, 211, 0.4), 0 1px 2px rgba(0, 0, 0, 0.12);
    }
    .form-factor-btn.active .label { color: #ffffff; }
    .form-factor-btn .icon { 
      display: flex; align-items: center; justify-content: center;
      width: 18px; height: 18px; flex-shrink: 0;
    }
    .form-factor-btn .icon svg {
      color: #706e6b;
      display: block;
    }
    .form-factor-btn:hover .icon svg { color: #181818; }
    .form-factor-btn.active .icon svg { color: #ffffff; }
    .form-factor-btn .label { font-size: 11px; font-weight: 600; }

    /* Edit Toolbar */
    .edit-toolbar {
      display: flex; justify-content: space-between; align-items: center;
      padding: 12px 16px; background: #fef7e6; border: 1px solid #dddbda;
      border-radius: 4px; border-left: 4px solid #fe9339; margin-top: 12px;
      gap: 16px; flex-wrap: wrap;
    }
    .toolbar-message {
      display: flex; align-items: center; gap: 8px; color: #514f4d;
      font-size: 12px; font-weight: 500;
    }
    .toolbar-message svg { flex-shrink: 0; }
    .toolbar-actions { display: flex; gap: 8px; }
    .toolbar-btn {
      display: flex; align-items: center; gap: 6px; padding: 8px 14px;
      background: #0176d3; border: 1px solid #0176d3; border-radius: 4px;
      color: #ffffff; cursor: pointer; font-size: 12px; font-weight: 600;
      transition: all 0.1s ease; box-shadow: 0 2px 4px rgba(1, 118, 211, 0.3);
    }
    .toolbar-btn svg { display: block; }
    .toolbar-btn:hover {
      background: #014486; border-color: #014486;
      box-shadow: 0 2px 6px rgba(1, 118, 211, 0.4);
    }
    .toolbar-btn:disabled {
      background: #c9c7c5; border-color: #c9c7c5;
      color: #706e6b; cursor: not-allowed; opacity: 0.6;
      box-shadow: none;
    }
    .toolbar-btn.secondary {
      background: #ffffff; border-color: #dddbda; color: #181818;
      box-shadow: 0 2px 2px rgba(0, 0, 0, 0.05);
    }
    .toolbar-btn.secondary:hover {
      background: #f3f3f3; border-color: #c9c7c5;
    }
    .toolbar-btn.secondary:disabled {
      background: #f3f3f3; color: #c9c7c5;
    }

    /* Validation Warnings */
    .validation-warnings {
      margin: 16px 0; padding: 16px; background: #fef7e6;
      border: 1px solid #dddbda; border-radius: 4px;
      border-left: 4px solid #fe9339;
    }
    .warning-header {
      font-size: 14px; font-weight: 700; color: #514f4d;
      margin-bottom: 10px; display: flex; align-items: center; gap: 8px;
    }
    .warning-item {
      font-size: 12px; color: #514f4d; padding: 6px 10px;
      background: #ffffff; border-radius: 4px; margin-bottom: 6px;
      border-left: 3px solid #fe9339;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
    }
    .warning-item:last-child { margin-bottom: 0; }

    /* Viewport Container */
    .viewport-container {
      display: flex; flex-direction: column; align-items: center; /* Center horizontally */
      background: #f3f3f3; border-radius: 4px;
      min-height: 200px; overflow: hidden;
      width: 100%;
    }
    .viewport-wrapper {
      width: 100%; position: relative; overflow: hidden;
      cursor: grab; background: #f3f3f3;
      height: 100vh;
      display: flex; justify-content: center; align-items: flex-start; /* Center content */
      padding: 20px;
    }
    .viewport-wrapper.panning {
      cursor: grabbing;
    }
    .viewport-frame {
      background: #fafaf9; border-radius: 4px;
      box-shadow: inset 0 0 0 1px #dddbda;
      overflow: visible; transition: width 0.3s ease;
      transform-origin: center top; /* Center the zoom origin */
    }
    .viewport-frame.large { width: 1200px; }
    .viewport-frame.mediumlandscape { width: 992px; }
    .viewport-frame.medium { width: 768px; }
    .viewport-frame.small { width: 360px; }

    /* Zoom Controls */
    .zoom-controls {
      position: absolute; top: 16px; right: 16px; z-index: 100;
      display: flex; flex-direction: column; gap: 8px;
      background: #ffffff; border: 1px solid #dddbda;
      border-radius: 4px; padding: 8px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
    }
    .zoom-btn {
      width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;
      background: #ffffff; border: 1px solid #dddbda;
      border-radius: 4px; cursor: pointer; color: #181818;
      font-weight: 700; font-size: 16px; transition: all 0.1s ease;
    }
    .zoom-btn:hover {
      background: #f3f3f3; border-color: #c9c7c5;
    }
    .zoom-btn:active {
      background: #e5e5e5;
    }
    .zoom-btn:disabled {
      opacity: 0.4; cursor: not-allowed;
    }
    .zoom-level {
      font-size: 11px; color: #706e6b; text-align: center;
      padding: 4px 0; font-weight: 600;
    }

    /* Regions Container - CSS Grid */
    .regions-container {
      padding: 16px;
      min-height: 400px;
      /* Grid styles will be applied dynamically via JavaScript */
    }
    .region {
      border: 1px solid #838383; background: #ffffff;
      border-radius: 4px; overflow: hidden; display: flex; flex-direction: column;
      min-width: 0; /* Allow grid items to shrink */
      min-height: 0; /* Allow grid items to shrink */
    }
    .region-title {
      padding: 12px 16px; font-weight: 700; background: #fafaf9;
      border-bottom: 1px solid #dddbda; font-size: 13px; color: #181818;
    }
    .region-type { color: #0176d3; font-size: 11px; font-weight: 600; }
    .region-sub {
      padding: 8px 16px; color: #706e6b; font-size: 11px;
      border-bottom: 1px solid #ecebea; background: #fafaf9;
    }
    .components { display: flex; flex-direction: column; gap: 10px; padding: 12px; background: #fafaf9; }
    .component {
      border: 1px solid #dddbda; border-radius: 4px;
      padding: 10px; background: #ffffff;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
      transition: all 0.2s ease;
    }
    /* Edit Mode Component States */
    body.edit-mode .component {
      cursor: move; position: relative;
    }
    body.edit-mode .component:hover {
      box-shadow: 0 2px 8px rgba(1, 118, 211, 0.3);
      border-color: #0176d3; transform: translateY(-1px);
    }
    body.edit-mode .component::before {
      content: '⋮⋮'; position: absolute; left: 6px; top: 50%;
      transform: translateY(-50%); color: #c9c7c5; font-size: 14px;
      letter-spacing: -2px; opacity: 0; transition: opacity 0.2s ease;
    }
    body.edit-mode .component:hover::before { opacity: 1; }
    .component.dragging {
      opacity: 0.4; transform: scale(0.95);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
    }
    .component.drag-over {
      border: 2px dashed #0176d3; background: #e3f3ff;
      padding: 9px; /* Adjust for thicker border */
    }
    /* Drop Zone Feedback */
    .region.drop-target {
      background: #e3f3ff; border-color: #0176d3;
      box-shadow: inset 0 0 0 2px #0176d3;
    }
    .region.drop-target .components {
      background: #f0f9ff; min-height: 60px;
      border: 2px dashed #0176d3; border-radius: 4px;
    }
    .components.drop-over {
      background: #d9efff;
    }
    .component-header {
      display: flex; justify-content: space-between; align-items: baseline;
      gap: 10px; margin-bottom: 8px;
    }
    .component-name { font-weight: 700; color: #181818; font-size: 12px; }
    .component-type { font-size: 10px; color: #0176d3; font-weight: 700; }
    .properties { display: flex; flex-direction: column; gap: 6px; }
    .prop {
      display: grid; grid-template-columns: 130px 1fr; gap: 8px;
      font-size: 11px; background: #f3f3f3;
      border: 1px solid #ecebea; padding: 6px 8px; border-radius: 4px;
    }
    .prop .k { color: #706e6b; font-weight: 700; }
    .prop .v { color: #181818; word-break: break-word; }
    .prop .type { color: #706e6b; font-size: 10px; font-weight: 500; }
    .prop.empty {
      display: block; padding: 8px; color: #706e6b;
      background: #ffffff; border: 1px dashed #dddbda;
      text-align: center; font-size: 10px;
    }
    .empty {
      padding: 12px; color: #706e6b; text-align: center;
      border: 1px dashed #dddbda; border-radius: 4px;
      background: #fafaf9; font-size: 11px;
    }
    .visibility {
      margin-top: 8px; padding: 8px; background: #fef7e6;
      border: 1px solid #dddbda; border-radius: 4px;
      border-left: 3px solid #fe9339;
    }
    .vis-title {
      font-size: 10px; font-weight: 700; color: #514f4d;
      text-transform: uppercase; margin-bottom: 4px;
    }
    .logic { font-size: 10px; color: #514f4d; margin-bottom: 4px; }
    .cond { font-size: 10px; color: #514f4d; }
    .cond .op { color: #fe9339; font-weight: 700; padding: 0 4px; }
    .item-instance {
      background: #f3f3f3; border: 1px solid #dddbda;
      border-radius: 4px; padding: 10px; margin-top: 8px;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
    }
    .item-title {
      font-size: 10px; font-weight: 700; color: #706e6b;
      text-transform: uppercase; margin-bottom: 6px;
    }
    .field-block {
      background: #ffffff; border-radius: 4px; padding: 8px; margin-bottom: 8px;
      border: 1px solid #ecebea;
    }
    .field-title { font-size: 11px; color: #181818; font-weight: 600; margin-bottom: 6px; }
  </style>`;
  }

  /**
   * Generate JavaScript for form factor switching
   */
  private generateScript(supportedFormFactors: string[], templateInfo: TemplateConfigV2['templates'][number] | null, filePath?: string): string {
    // Serialize grid config for JavaScript
    const gridConfig = templateInfo?.cssGrid || {};
    const gridConfigJson = JSON.stringify(gridConfig);

    return `<script>
    (function() {
      // Acquire VS Code API for message passing
      const vscode = acquireVsCodeApi();
      
      // File path for saving
      const filePath = ${filePath ? `'${this.escapeHtml(filePath)}'` : 'null'};
      
      // Get viewport elements
      const viewportFrame = document.getElementById('viewport-frame');
      const viewportWrapper = document.getElementById('viewport-wrapper');
      const viewportContainer = viewportWrapper.parentElement;
      const formFactorButtons = document.querySelectorAll('.form-factor-btn');
      const regionsContainer = document.querySelector('.regions-container');
      
      // Get zoom control elements
      const zoomInBtn = document.getElementById('zoom-in');
      const zoomOutBtn = document.getElementById('zoom-out');
      const zoomResetBtn = document.getElementById('zoom-reset');
      const zoomLevelElement = document.getElementById('zoom-level');

      // Get mode toggle elements
      const viewModeBtn = document.getElementById('view-mode-btn');
      const editModeBtn = document.getElementById('edit-mode-btn');
      const editToolbar = document.getElementById('edit-toolbar');
      const editStatus = document.getElementById('edit-status');
      const saveChangesBtn = document.getElementById('save-changes-btn');
      const discardChangesBtn = document.getElementById('discard-changes-btn');

      // Mode state
      let isEditMode = false;
      let hasChanges = false;
      let changeHistory = [];
      let draggedComponent = null;
      let originalData = null;

      // Form factor dimensions - Updated with preferred dimensions
      const formFactorDimensions = {
        'Large': { width: 1200, label: 'Desktop (1200px)' },
        'MediumLandscape': { width: 992, label: 'Tablet Landscape (992px)' },
        'Medium': { width: 768, label: 'Tablet Portrait (768px)' },
        'Small': { width: 360, label: 'Mobile (360px)' }
      };

      // CSS Grid configuration for each form factor
      const gridConfig = ${gridConfigJson};

      // Get saved form factor from localStorage or default to first supported
      const savedFormFactor = localStorage.getItem('flexipage-form-factor');
      const defaultFormFactor = ${JSON.stringify(supportedFormFactors[0])};
      let currentFormFactor = savedFormFactor && ${JSON.stringify(supportedFormFactors)}.includes(savedFormFactor) 
        ? savedFormFactor 
        : defaultFormFactor;

      // Pan and Zoom state
      let userZoom = 1.0; // User's current zoom level (1.0 = 100% = native size)
      let fitToWidthZoom = 1.0; // Calculated zoom that fits content to width
      let panX = 0;
      let panY = 0;
      let isPanning = false;
      let startX = 0;
      let startY = 0;
      const MIN_ZOOM = 0.1;
      const MAX_ZOOM = 4.0;
      const ZOOM_STEP = 0.25;

      // Calculate fit-to-width zoom level
      function calculateFitToWidthZoom() {
        const dimInfo = formFactorDimensions[currentFormFactor];
        if (!dimInfo) return 1.0;

        const viewportWidth = dimInfo.width;
        const availableWidth = viewportWrapper.clientWidth || document.body.clientWidth - 48;
        
        // Calculate zoom that makes content fit width
        fitToWidthZoom = availableWidth / viewportWidth;
        
        // Clamp to reasonable values
        fitToWidthZoom = Math.max(MIN_ZOOM, Math.min(1.0, fitToWidthZoom));
        
        return fitToWidthZoom;
      }

      // Initialize zoom to 100% (native size)
      function initializeZoom() {
        calculateFitToWidthZoom(); // Calculate for reset button
        userZoom = 1.0; // Start at 100% (native size)
        applyTransform();
      }

      // Apply zoom and pan transform to viewport frame
      function applyTransform() {
        // Apply single transform with user zoom and pan
        viewportFrame.style.transform = 'scale(' + userZoom + ') translate(' + panX + 'px, ' + panY + 'px)';
        
        // Update zoom level display (shows actual zoom: 100% = native size)
        const zoomPercent = Math.round(userZoom * 100);
        zoomLevelElement.textContent = zoomPercent + '%';
        
        // Update button states
        zoomInBtn.disabled = userZoom >= MAX_ZOOM;
        zoomOutBtn.disabled = userZoom <= MIN_ZOOM;
      }

      // Zoom in function
      function zoomIn() {
        if (userZoom < MAX_ZOOM) {
          userZoom = Math.min(MAX_ZOOM, userZoom + ZOOM_STEP);
          applyTransform();
        }
      }

      // Zoom out function
      function zoomOut() {
        if (userZoom > MIN_ZOOM) {
          userZoom = Math.max(MIN_ZOOM, userZoom - ZOOM_STEP);
          applyTransform();
        }
      }

      // Reset zoom and pan to fit-to-width
      function resetZoom() {
        userZoom = 1.0; // Reset to 100%
        panX = 0;
        panY = 0;
        applyTransform();
      }

      // Mouse wheel zoom
      function handleWheel(e) {
        // Disable zoom in edit mode
        if (isEditMode) return;
        
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          
          const delta = -Math.sign(e.deltaY);
          const newZoom = userZoom + (delta * ZOOM_STEP);
          
          if (newZoom >= MIN_ZOOM && newZoom <= MAX_ZOOM) {
            userZoom = newZoom;
            applyTransform();
          }
        }
      }

      // Pan functions
      function handleMouseDown(e) {
        // Disable panning in edit mode
        if (isEditMode) return;
        
        // Only pan if left mouse button
        if (e.button !== 0) return;
        
        isPanning = true;
        startX = e.clientX - panX;
        startY = e.clientY - panY;
        viewportWrapper.classList.add('panning');
        e.preventDefault();
      }

      function handleMouseMove(e) {
        if (!isPanning || isEditMode) return;
        
        panX = e.clientX - startX;
        panY = e.clientY - startY;
        applyTransform();
      }

      function handleMouseUp() {
        if (isEditMode) return;
        isPanning = false;
        viewportWrapper.classList.remove('panning');
      }

      function handleMouseLeave() {
        if (isPanning) {
          isPanning = false;
          viewportWrapper.classList.remove('panning');
        }
      }

      // Mode switching functions
      function switchToViewMode() {
        isEditMode = false;
        document.body.classList.remove('edit-mode');
        viewModeBtn.classList.add('active');
        editModeBtn.classList.remove('active');
        editToolbar.style.display = 'none';
        
        // Re-enable zoom and pan
        viewportWrapper.style.cursor = 'grab';
        document.querySelector('.zoom-controls').style.display = 'flex';
        
        // Disable dragging on components
        const components = document.querySelectorAll('.component');
        components.forEach(comp => {
          comp.draggable = false;
          comp.ondragstart = null;
          comp.ondragend = null;
        });
      }

      function switchToEditMode() {
        isEditMode = true;
        document.body.classList.add('edit-mode');
        editModeBtn.classList.add('active');
        viewModeBtn.classList.remove('active');
        editToolbar.style.display = 'flex';
        
        // Disable zoom/pan interactions in edit mode
        viewportWrapper.style.cursor = 'default';
        document.querySelector('.zoom-controls').style.display = 'none';
        
        // Reset zoom to 100% and pan to center for editing
        userZoom = 1.0;
        panX = 0;
        panY = 0;
        applyTransform();
        
        // Enable dragging on components
        initializeDragAndDrop();
      }

      // Track changes
      function markAsChanged() {
        hasChanges = true;
        saveChangesBtn.disabled = false;
        discardChangesBtn.disabled = false;
        editStatus.textContent = 'Unsaved changes - Click Save to apply';
      }

      // Capture current layout structure for saving
      function captureCurrentState() {
        const layout = {};
        const regions = document.querySelectorAll('.region');
        
        regions.forEach(region => {
          const regionName = region.dataset.regionName;
          const componentsContainer = region.querySelector('.components');
          
          if (!componentsContainer) {
            layout[regionName] = [];
            return;
          }
          
          // Get all direct children that are components or item-instances
          const children = Array.from(componentsContainer.children).filter(child => 
            child.classList.contains('component') || child.classList.contains('item-instance')
          );
          
          // Store component metadata (not DOM elements)
          layout[regionName] = children.map(comp => ({
            id: comp.dataset.componentId || 'item-instance',
            name: comp.dataset.componentName || comp.querySelector('.component-name')?.textContent || 'unknown'
          }));
        });
        
        return layout;
      }

      // Discard changes by reloading the file
      function discardChanges() {
        if (!filePath) {
          editStatus.textContent = '❌ Error: Cannot reload file';
          return;
        }
        
        // Show loading state
        editStatus.textContent = 'Reloading...';
        saveChangesBtn.disabled = true;
        discardChangesBtn.disabled = true;
        
        // Send reload message to VS Code extension
        vscode.postMessage({
          type: 'reloadFlexipage',
          filePath: filePath
        });
      }

      // Initialize drag and drop
      function initializeDragAndDrop() {
        // Remove old listeners first to prevent duplicates
        const oldComponents = document.querySelectorAll('.component');
        oldComponents.forEach(comp => {
          comp.draggable = false;
          comp.removeEventListener('dragstart', handleDragStart);
          comp.removeEventListener('dragend', handleDragEnd);
        });
        
        const oldContainers = document.querySelectorAll('.components');
        oldContainers.forEach(container => {
          container.removeEventListener('dragover', handleDragOver);
          container.removeEventListener('dragleave', handleDragLeave);
          container.removeEventListener('drop', handleDrop);
        });
        
        // Now add new listeners
        const components = document.querySelectorAll('.component');
        const componentContainers = document.querySelectorAll('.components');
        
        console.log('Initializing drag and drop for', components.length, 'components');
        
        // Make components draggable
        components.forEach(comp => {
          comp.draggable = true;
          comp.addEventListener('dragstart', handleDragStart);
          comp.addEventListener('dragend', handleDragEnd);
        });
        
        // Make component containers drop targets
        componentContainers.forEach(container => {
          container.addEventListener('dragover', handleDragOver);
          container.addEventListener('dragleave', handleDragLeave);
          container.addEventListener('drop', handleDrop);
        });
      }

      // Drag and drop handlers
      function handleDragStart(e) {
        draggedComponent = e.target;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/html', e.target.innerHTML);
        
        setTimeout(() => {
          e.target.classList.add('dragging');
        }, 0);
      }

      function handleDragEnd(e) {
        e.target.classList.remove('dragging');
        
        // Remove all drop zone highlights
        document.querySelectorAll('.drop-target').forEach(el => {
          el.classList.remove('drop-target');
        });
        document.querySelectorAll('.drop-over').forEach(el => {
          el.classList.remove('drop-over');
        });
      }

      function handleDragOver(e) {
        if (e.preventDefault) {
          e.preventDefault();
        }
        e.dataTransfer.dropEffect = 'move';
        
        const container = e.currentTarget;
        container.classList.add('drop-over');
        container.closest('.region').classList.add('drop-target');
        
        return false;
      }

      function handleDragLeave(e) {
        const container = e.currentTarget;
        container.classList.remove('drop-over');
        
        // Only remove drop-target if we're leaving the region entirely
        if (!container.contains(e.relatedTarget)) {
          container.closest('.region').classList.remove('drop-target');
        }
      }

      function handleDrop(e) {
        if (e.stopPropagation) {
          e.stopPropagation();
        }
        e.preventDefault();
        
        const targetContainer = e.currentTarget;
        const targetRegion = targetContainer.dataset.regionName;
        const sourceRegion = draggedComponent.dataset.region;
        
        // Remove empty message if present
        const emptyMsg = targetContainer.querySelector('.empty');
        if (emptyMsg) {
          emptyMsg.remove();
        }
        
        // Move component to new location
        targetContainer.appendChild(draggedComponent);
        
        // Update component's region data
        draggedComponent.dataset.region = targetRegion;
        
        // Track change
        changeHistory.push({
          component: draggedComponent.dataset.componentName,
          from: sourceRegion,
          to: targetRegion,
          timestamp: Date.now()
        });
        
        markAsChanged();
        
        // Remove drop indicators
        targetContainer.classList.remove('drop-over');
        targetContainer.closest('.region').classList.remove('drop-target');
        
        // Check if source region is now empty
        const sourceContainer = document.querySelector(\`.components[data-region-name="\${sourceRegion}"]\`);
        if (sourceContainer && sourceContainer.querySelectorAll('.component').length === 0) {
          sourceContainer.innerHTML = '<div class="empty">No component instances in this region</div>';
        }
        
        return false;
      }

      // Apply form factor
      function applyFormFactor(formFactor) {
        currentFormFactor = formFactor;
        localStorage.setItem('flexipage-form-factor', formFactor);

        // Update button states
        formFactorButtons.forEach(btn => {
          if (btn.dataset.formFactor === formFactor) {
            btn.classList.add('active');
          } else {
            btn.classList.remove('active');
          }
        });

        // Update viewport frame
        viewportFrame.className = 'viewport-frame ' + formFactor.toLowerCase();
        
        // Apply CSS Grid styles from config
        const grid = gridConfig[formFactor];
        if (grid && regionsContainer) {
          regionsContainer.style.display = 'grid';
          regionsContainer.style.gridTemplateColumns = grid['grid-template-columns'];
          regionsContainer.style.gridTemplateRows = grid['grid-template-rows'];
          regionsContainer.style.gridTemplateAreas = grid['grid-template-areas'];
          regionsContainer.style.gap = '16px';
        } else {
          // Fallback to flex layout if no grid config
          regionsContainer.style.display = 'flex';
          regionsContainer.style.flexWrap = 'wrap';
          regionsContainer.style.gap = '16px';
        }

        // Reset zoom and pan when changing form factor
        panX = 0;
        panY = 0;

        // Initialize zoom to fit width after a small delay to ensure viewport width is updated
        setTimeout(initializeZoom, 50);
      }

      // Add click handlers to form factor buttons
      formFactorButtons.forEach(btn => {
        btn.addEventListener('click', () => {
          const formFactor = btn.dataset.formFactor;
          applyFormFactor(formFactor);
        });
      });

      // Add zoom control event listeners
      zoomInBtn.addEventListener('click', zoomIn);
      zoomOutBtn.addEventListener('click', zoomOut);
      zoomResetBtn.addEventListener('click', resetZoom);

      // Add wheel event listener for zoom
      viewportWrapper.addEventListener('wheel', handleWheel, { passive: false });

      // Add pan event listeners
      viewportWrapper.addEventListener('mousedown', handleMouseDown);
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      viewportWrapper.addEventListener('mouseleave', handleMouseLeave);

      // Handle window resize
      let resizeTimeout;
      window.addEventListener('resize', () => {
        clearTimeout(resizeTimeout);
        resizeTimeout = setTimeout(() => {
          const oldFitZoom = fitToWidthZoom;
          calculateFitToWidthZoom();
          
          // If user was at fit zoom (within 1%), maintain fit zoom on resize
          if (Math.abs(userZoom - oldFitZoom) < 0.01) {
            userZoom = fitToWidthZoom;
          }
          // Otherwise keep user's custom zoom level
          
          applyTransform();
        }, 100);
      });

      // Mode toggle event listeners
      viewModeBtn.addEventListener('click', () => {
        if (hasChanges) {
          discardChanges();
        } else {
          switchToViewMode();
        }
      });

      editModeBtn.addEventListener('click', () => {
        switchToEditMode();
      });

      // Discard button listener - discard immediately without confirmation
      discardChangesBtn.addEventListener('click', () => {
        discardChanges();
      });

      saveChangesBtn.addEventListener('click', () => {
        if (!filePath) {
          editStatus.textContent = '❌ Error: File path not available';
          return;
        }
        
        // Capture updated layout
        const updatedLayout = captureCurrentState();
        
        // Show visual feedback
        editStatus.textContent = 'Saving changes...';
        saveChangesBtn.disabled = true;
        
        // Send message to VS Code extension to save changes
        vscode.postMessage({
          type: 'saveFlexipage',
          data: {
            layout: updatedLayout,
            changes: changeHistory
          },
          filePath: filePath
        });
        
        console.log('Save request sent to VS Code extension');
        console.log('Layout changes:', changeHistory);
        console.log('Updated layout:', updatedLayout);
      });

      // Listen for messages from VS Code extension
      window.addEventListener('message', (event) => {
        const message = event.data;
        
        switch (message.type) {
          case 'saveDone':
            hasChanges = false;
            saveChangesBtn.disabled = true;
            discardChangesBtn.disabled = true;
            editStatus.textContent = '✓ Changes saved successfully!';
            originalData = captureCurrentState();
            break;
            
          case 'saveError':
            saveChangesBtn.disabled = false;
            editStatus.textContent = \`❌ Save failed: \${message.error}\`;
            break;
        }
      });

      // Apply initial form factor
      applyFormFactor(currentFormFactor);
    })();
  </script>`;
  }

  private escapeHtml(text: string): string {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}


