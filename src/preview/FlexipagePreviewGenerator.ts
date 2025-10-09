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

  public generateHTML(flexi: SalesforceFlexipage, fileName: string): string {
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
        <div class="form-factor-controls">
          ${formFactorButtons}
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
        <div class="meta-item" id="scale-info"><span class="label">Scale</span><span class="value" id="scale-value">100%</span></div>
      </div>
    </div>

    ${validationHTML}

    <div class="viewport-container">
      <div class="viewport-wrapper">
        <div id="viewport-frame" class="viewport-frame">
          <div class="regions-container">
            ${regionsHTML || '<div class="empty">No regions found in this FlexiPage</div>'}
          </div>
        </div>
      </div>
    </div>
  </div>

  ${this.generateScript(supportedFormFactors, templateInfo)}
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
      const comps = (region.componentInstances || []).map(comp => this.generateComponentHTML(comp)).join('');
      const itemInst = (region.itemInstances || []).map(ii => this.generateItemInstanceHTML(ii)).join('');

      // Get grid area for this region
      const gridArea = this.getGridArea(region.name);

      return `
        <section class="region" data-region-name="${this.escapeHtml(region.name)}" data-grid-area="${gridArea}" style="grid-area: ${gridArea};">
          <div class="region-title">
            ${this.escapeHtml(region.name)}
            ${region.type ? ` <span class="region-type">(${this.escapeHtml(region.type)})</span>` : ''}
          </div>
          ${region.mode ? `<div class="region-sub">Mode: ${this.escapeHtml(region.mode)}</div>` : ''}
          <div class="components">${comps || '<div class="empty">No component instances in this region</div>'}</div>
          ${itemInst}
        </section>
      `;
    }).join('');
  }

  /**
   * Generate HTML for a single component
   */
  private generateComponentHTML(comp: any): string {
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
    
    return `
      <div class="component">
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
  private generateItemInstanceHTML(ii: any): string {
    const field = ii.fieldInstance;
    const comp = ii.componentInstance;
    const fieldProps = (field?.fieldInstanceProperties || []).map((p: any) => `
        <div class="prop"><span class="k">${this.escapeHtml(p.name)}</span><span class="v">${this.escapeHtml(p.value)}</span></div>
    `).join('');
    
    const compHtml = comp ? `
      <div class="component">
        <div class="component-header">
          <div class="component-name">${this.escapeHtml(comp.componentName || comp.identifier)}</div>
          ${comp.identifier ? `<div class="component-type">${this.escapeHtml(comp.identifier)}</div>` : ''}
        </div>
        <div class="properties">${(comp.componentInstanceProperties || []).map((p: any) => `
            <div class="prop"><span class="k">${this.escapeHtml(p.name)}${p.type ? ` <span class="type">(${this.escapeHtml(p.type)})</span>` : ''}</span><span class="v">${this.escapeHtml(p.value)}</span></div>
        `).join('') || '<div class="prop empty">No properties</div>'}</div>
      </div>
    ` : '';
    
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
    .container { padding: 20px 24px; }
    .header {
      display: flex; flex-direction: column; gap: 10px; margin-bottom: 20px;
      padding: 16px 20px; border: 1px solid #dddbda; border-radius: 4px;
      background: #ffffff; box-shadow: 0 2px 4px rgba(0, 0, 0, 0.07);
    }
    .title-row { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; }
    .title { display: flex; align-items: center; gap: 10px; font-size: 18px; font-weight: 700; color: #181818; }
    .icon { width: 34px; height: 34px; border-radius: 4px; display: flex; align-items: center; justify-content: center; color: #ffffff; font-size: 20px; }
    .subtitle { color: #706e6b; font-size: 12px; }
    .meta { display: flex; flex-wrap: wrap; gap: 12px; }
    .meta-item { display: flex; gap: 8px; align-items: center; background: #f3f3f3; border: 1px solid #dddbda; border-radius: 4px; padding: 6px 10px; }
    .label { color:rgb(83, 83, 83); font-size: 11px; text-transform: uppercase; letter-spacing: .4px; }
    .value { color: #181818; font-size: 13px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; max-width: 40vh; }
    
    /* Form Factor Controls */
    .form-factor-controls { display: flex; gap: 8px; }
    .form-factor-btn {
      display: flex; align-items: center; gap: 6px; padding: 8px 12px;
      background: #ffffff; border: 1px solid #dddbda;
      border-radius: 4px; color: #181818; cursor: pointer;
      transition: all 0.1s ease; font-size: 12px; font-weight: 400;
      box-shadow: 0 2px 2px rgba(0, 0, 0, 0.05);
    }
    .form-factor-btn:hover {
      background: #f3f3f3; border-color: #c9c7c5;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.07);
    }
    .form-factor-btn.active {
      background: #0176d3;
      border-color: #0176d3; color: #ffffff;
      box-shadow: 0 2px 4px rgba(1, 118, 211, 0.3);
    }
    .form-factor-btn.active .label { color: #ffffff; }
    .form-factor-btn .icon { 
      display: flex; align-items: center; justify-content: center;
      width: 20px; height: 20px;
    }
    .form-factor-btn .icon svg {
      color: #0176d3;
      display: block;
    }
    .form-factor-btn.active .icon svg { color: #ffffff; }
    .form-factor-btn .label { font-size: 11px; }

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
      display: flex; flex-direction: column; align-items: flex-start; gap: 12px;
      background: #ffffff; border-radius: 4px;
      min-height: 500px; overflow: hidden;
      transform-origin: 0 0;
      box-shadow: 0 2px 4px rgba(0, 0, 0, 0.07);
    }
    .viewport-wrapper {
      width: 100%;
    }
    .viewport-frame {
      background: #fafaf9; border-radius: 4px;
      box-shadow: inset 0 0 0 1px #dddbda;
      overflow: auto; transition: width 0.3s ease;
    }
    .viewport-frame.large { width: 1200px; }
    .viewport-frame.mediumlandscape { width: 992px; }
    .viewport-frame.medium { width: 768px; }
    .viewport-frame.small { width: 360px; }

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
  private generateScript(supportedFormFactors: string[], templateInfo: TemplateConfigV2['templates'][number] | null): string {
    // Serialize grid config for JavaScript
    const gridConfig = templateInfo?.cssGrid || {};
    const gridConfigJson = JSON.stringify(gridConfig);

    return `<script>
    (function() {
      // Get viewport elements
      const viewportFrame = document.getElementById('viewport-frame');
      const viewportWrapper = viewportFrame.parentElement;
      const viewportContainer = viewportWrapper.parentElement;
      const scaleValueElement = document.getElementById('scale-value');
      const formFactorButtons = document.querySelectorAll('.form-factor-btn');
      const regionsContainer = document.querySelector('.regions-container');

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

      // Calculate and apply scale to fit viewport in container
      function updateScale() {
        const dimInfo = formFactorDimensions[currentFormFactor];
        if (!dimInfo) return;

        const viewportWidth = dimInfo.width;
        const availableWidth = viewportContainer.parentElement.clientWidth - 40; // Account for container padding
        
        // Set the container width to match form factor
        viewportContainer.style.width = viewportWidth + 'px';
        
        // Always calculate scale to fill available space
        const scale = availableWidth / viewportWidth;
        const scalePercent = Math.round(scale * 100);
        
        // Apply scale (can be up or down)
        viewportContainer.style.transform = 'scale(' + scale + ')';
        
        // Update scale value in header
        if (scaleValueElement) {
          scaleValueElement.textContent = scalePercent + '%';
        }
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

        // Update scale after a small delay to ensure viewport width is updated
        setTimeout(updateScale, 50);
      }

      // Add click handlers to buttons
      formFactorButtons.forEach(btn => {
        btn.addEventListener('click', () => {
          const formFactor = btn.dataset.formFactor;
          applyFormFactor(formFactor);
        });
      });

      // Handle window resize
      let resizeTimeout;
      window.addEventListener('resize', () => {
        clearTimeout(resizeTimeout);
        resizeTimeout = setTimeout(updateScale, 100);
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


