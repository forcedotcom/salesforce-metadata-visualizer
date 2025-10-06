import { SalesforceFlexipage } from '../parser/FlexipageParser';

export class FlexipagePreviewGenerator {
  public generateHTML(flexi: SalesforceFlexipage, fileName: string): string {
    const regionsHTML = flexi.regions.map(region => {
      const comps = (region.componentInstances || []).map(comp => {
        const props = (comp.componentInstanceProperties || []).map(p => `
            <div class=\"prop\"><span class=\"k\">${this.escapeHtml(p.name)}${p.type ? ` <span class=\\\"type\\\">(${this.escapeHtml(p.type)})</span>` : ''}</span><span class=\"v\">${this.escapeHtml(p.value)}</span></div>
        `).join('');
        const vis = comp.visibility && comp.visibility.conditions && comp.visibility.conditions.length > 0 ? `
            <div class=\"visibility\">
              <div class=\"vis-title\">Visibility</div>
              ${comp.visibility.conditionLogic ? `<div class=\\\"logic\\\">${this.escapeHtml(comp.visibility.conditionLogic)}</div>` : ''}
              ${comp.visibility.conditions.map(c => `<div class=\\\"cond\\\">${this.escapeHtml(c.leftValue || '')} <span class=\\\"op\\\">${this.escapeHtml(c.operator || '')}</span> ${this.escapeHtml(c.rightValue || '')}</div>`).join('')}
            </div>
        ` : '';
        return `
          <div class=\"component\">
            <div class=\"component-header\">
              <div class=\"component-name\">${this.escapeHtml(comp.componentName || comp.identifier)}</div>
              ${comp.identifier ? `<div class=\\\"component-type\\\">${this.escapeHtml(comp.identifier)}</div>` : ''}
            </div>
            <div class=\"properties\">${props || '<div class=\"prop empty\">No properties</div>'}</div>
            ${vis}
          </div>
        `;
      }).join('');

      const itemInst = (region.itemInstances || []).map(ii => {
        const field = ii.fieldInstance;
        const comp = ii.componentInstance;
        const fieldProps = (field?.fieldInstanceProperties || []).map(p => `
            <div class=\"prop\"><span class=\"k\">${this.escapeHtml(p.name)}</span><span class=\"v\">${this.escapeHtml(p.value)}</span></div>
        `).join('');
        const compHtml = comp ? `
          <div class=\"component\">
            <div class=\"component-header\">
              <div class=\"component-name\">${this.escapeHtml(comp.componentName || comp.identifier)}</div>
              ${comp.identifier ? `<div class=\\\"component-type\\\">${this.escapeHtml(comp.identifier)}</div>` : ''}
            </div>
            <div class=\"properties\">${(comp.componentInstanceProperties || []).map(p => `
                <div class=\"prop\"><span class=\"k\">${this.escapeHtml(p.name)}${p.type ? ` <span class=\\\"type\\\">(${this.escapeHtml(p.type)})</span>` : ''}</span><span class=\"v\">${this.escapeHtml(p.value)}</span></div>
            `).join('') || '<div class=\"prop empty\">No properties</div>'}</div>
          </div>
        ` : '';
        return `
          <div class=\"item-instance\">
            <div class=\"item-title\">Item Instance</div>
            ${field ? `<div class=\\\"field-block\\\"><div class=\\\"field-title\\\">Field: ${this.escapeHtml(field.fieldItem || '')}</div>${fieldProps || '<div class=\\\"prop empty\\\">No field properties</div>'}</div>` : ''}
            ${compHtml}
          </div>
        `;
      }).join('');

      return `
        <section class=\"region\">
          <div class=\"region-title\">${this.escapeHtml(region.name)}${region.type ? ` <span class=\\\"region-type\\\">(${this.escapeHtml(region.type)})</span>` : ''}</div>
          ${region.mode ? `<div class=\\\"region-sub\\\">Mode: ${this.escapeHtml(region.mode)}</div>` : ''}
          <div class=\"components\">${comps || '<div class=\"empty\">No component instances in this region</div>'}</div>
          ${itemInst}
        </section>
      `;
    }).join('');

    const objectBadge = (flexi.metadata as any).sobjectType ? `
      <div class="meta-item"><span class="label">Object</span><span class="value">${this.escapeHtml((flexi.metadata as any).sobjectType)}</span></div>
    ` : '';

    const templateBadge = (flexi.metadata as any).template?.name ? `
      <div class="meta-item"><span class="label">Template</span><span class="value">${this.escapeHtml((flexi.metadata as any).template.name)}</span></div>
    ` : '';

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>FlexiPage - ${this.escapeHtml(fileName)}</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; height: 100%; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
      background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
      color: #e2e8f0;
    }
    .container { padding: 20px 24px 120px; max-width: 1200px; margin: 0 auto; }
    .header {
      display: flex; flex-direction: column; gap: 10px; margin-bottom: 20px;
      padding: 16px 20px; border: 1px solid rgba(102,126,234,.25); border-radius: 10px;
      background: rgba(255,255,255,0.04); backdrop-filter: blur(8px);
    }
    .title { display: flex; align-items: center; gap: 10px; font-size: 18px; font-weight: 800; }
    .icon { width: 34px; height: 34px; border-radius: 8px; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg,#22c1c3,#667eea); }
    .subtitle { color: #94a3b8; font-size: 12px; }
    .meta { display: flex; flex-wrap: wrap; gap: 12px; }
    .meta-item { display: flex; gap: 8px; align-items: center; background: rgba(255,255,255,0.05); border: 1px solid rgba(102,126,234,.25); border-radius: 8px; padding: 6px 10px; }
    .label { color: #94a3b8; font-size: 11px; text-transform: uppercase; letter-spacing: .4px; }
    .value { color: #e2e8f0; font-size: 13px; font-weight: 700; }
    .grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px;
    }
    .region { border: 1px solid rgba(102,126,234,.25); background: rgba(255,255,255,0.04); border-radius: 12px; overflow: hidden; display: flex; flex-direction: column; }
    .region-title { padding: 12px 14px; font-weight: 700; background: rgba(102,126,234,0.12); border-bottom: 1px solid rgba(102,126,234,.25); }
    .region-sub { padding: 8px 14px; color: #94a3b8; font-size: 12px; border-bottom: 1px dashed rgba(102,126,234,.2); }
    .components { display: flex; flex-direction: column; gap: 10px; padding: 12px; }
    .component { border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 10px; background: rgba(255,255,255,0.03); }
    .component-header { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; margin-bottom: 8px; }
    .component-name { font-weight: 700; color: #cbd5e1; }
    .component-type { font-size: 11px; color: #60a5fa; font-weight: 700; }
    .properties { display: flex; flex-direction: column; gap: 6px; }
    .prop { display: grid; grid-template-columns: 140px 1fr; gap: 10px; font-size: 12px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); padding: 6px 8px; border-radius: 6px; }
    .prop .k { color: #94a3b8; font-weight: 700; }
    .prop .v { color: #e2e8f0; word-break: break-word; }
    .prop.empty { display: block; padding: 8px 10px; color: #94a3b8; background: rgba(255,255,255,0.03); border: 1px dashed rgba(255,255,255,0.08); text-align: center; }
    .empty { padding: 12px; color: #94a3b8; text-align: center; border: 1px dashed rgba(255,255,255,0.15); border-radius: 8px; background: rgba(255,255,255,0.02); }
    .footer { position: fixed; left: 0; right: 0; bottom: 0; padding: 8px 14px; background: rgba(255,255,255,0.05); border-top: 1px solid rgba(255,255,255,0.12); display: flex; justify-content: center; gap: 16px; font-size: 12px; color: #cbd5e1; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="title"><div class="icon">🧩</div>${this.escapeHtml((flexi.metadata as any).masterLabel || flexi.metadata.label)}</div>
      <div class="subtitle">${this.escapeHtml(fileName)}</div>
      <div class="meta">
        <div class="meta-item"><span class="label">Type</span><span class="value">${this.escapeHtml(flexi.metadata.type)}</span></div>
        ${objectBadge}
        ${templateBadge}
        <div class="meta-item"><span class="label">API</span><span class="value">${this.escapeHtml(flexi.metadata.apiVersion)}</span></div>
        <div class="meta-item"><span class="label">Regions</span><span class="value">${flexi.regions.length}</span></div>
        <div class="meta-item"><span class="label">Components</span><span class="value">${flexi.regions.reduce((n, r) => n + (r.componentInstances ? r.componentInstances.length : 0) + (r.itemInstances ? r.itemInstances.filter(i => (i as any).componentInstance).length : 0), 0)}</span></div>
      </div>
    </div>

    <div class="grid">
      ${regionsHTML || '<div class="empty">No regions found in this FlexiPage</div>'}
    </div>
  </div>

  <div class="footer">
    <div>Tip: Open different FlexiPages to compare layouts</div>
  </div>
</body>
</html>`;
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


