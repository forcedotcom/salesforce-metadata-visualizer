import * as fs from 'fs';
import * as xml2js from 'xml2js';

export interface FlexipageComponent {
  componentName: string;
  identifier: string;
  componentInstanceProperties: ComponentInstanceProperty[];
  visibility?: FlexipageVisibility;
}

export interface ComponentInstanceProperty {
  name: string;
  type?: string;
  value: string;
}

export interface FlexipageRegion {
  name: string;
  mode?: string;
  type: string;
  itemInstances: ItemInstance[];
  componentInstances: FlexipageComponent[];
}

export interface ItemInstance {
  componentInstance: FlexipageComponent;
  fieldInstance: FieldInstance;
}

export interface FieldInstance {
  fieldInstanceProperties: FieldInstanceProperty[];
  fieldItem: string;
  identifier: string;
}

export interface FieldInstanceProperty {
  name: string;
  value: string;
}


export interface FlexipageMetadata {
  label: string;
  masterLabel: string;
  type: string;
  apiVersion: string;
  template: FlexiPageTemplate;
  sobjectType?: string;
  flexiPageRegions?: FlexipageRegion[];
}

export interface FlexiPageTemplate {
  name: string;
  properties: ComponentInstanceProperty[];
}

export interface SalesforceFlexipage {
  metadata: FlexipageMetadata;
  regions: FlexipageRegion[];
}

export interface FlexipageVisibilityCondition {
  leftValue?: string;
  operator?: string;
  rightValue?: string;
}

export interface FlexipageVisibility {
  conditionLogic?: string;
  conditions: FlexipageVisibilityCondition[];
}

export class FlexipageParser {
  /** Check if a file is a Salesforce FlexiPage file */
  public isFlexipageFile(filePath: string): boolean {
    return filePath.endsWith('.flexipage-meta.xml');
  }

  /** Parse a Salesforce FlexiPage XML file into a structured model */
  public async parseFlexipageFile(filePath: string): Promise<SalesforceFlexipage> {
    try {
      const xmlContent = fs.readFileSync(filePath, 'utf-8');
      const parser = new xml2js.Parser({
        explicitArray: false,
        trim: true,
        normalize: true,
        attrkey: 'attr',
        charkey: 'value',
        explicitCharkey: false
      });

      const result = await parser.parseStringPromise(xmlContent);
      const flexi = result.FlexiPage || result.flexipage || result.flexiPage;
      if (!flexi) {
        throw new Error('Invalid FlexiPage XML: Root FlexiPage element not found');
      }

      const metadata: FlexipageMetadata = {
        label: flexi.label || flexi.masterLabel || 'Untitled FlexiPage',
        masterLabel: flexi.masterLabel || flexi.label || 'Untitled FlexiPage',
        type: flexi.type || flexi.flexiPageType || 'FlexiPage',
        apiVersion: flexi.apiVersion || '61.0',
        template: this.parseTemplate(flexi.template || flexi.templateName || {}),
        sobjectType: flexi.sobjectType,
        flexiPageRegions: []
      };

      const regions: FlexipageRegion[] = this.parseRegions(flexi);
      metadata.flexiPageRegions = regions;

      return { metadata, regions };
    } catch (error) {
      console.error('Error parsing FlexiPage file:', error);
      throw new Error(`Failed to parse FlexiPage file: ${error}`);
    }
  }

  private parseRegions(flexi: any): FlexipageRegion[] {
    const regions: FlexipageRegion[] = [];

    // Common containers that may hold region definitions
    // Examples seen in the wild:
    // - flexiPageRegions.flexiPageRegion
    // - regions.region
    // - region (direct)
    // Normalize to an array of raw region nodes, then map
    let rawRegions: any[] = [];

    const candidateContainers = [
      flexi.flexiPageRegions?.flexiPageRegion || flexi.flexiPageRegions,
      flexi.regions?.region || flexi.regions,
      flexi.region
    ].filter(Boolean);

    if (candidateContainers.length > 0) {
      const first = candidateContainers[0];
      rawRegions = Array.isArray(first) ? first : [first];
    }

    rawRegions.forEach((raw: any) => {
      const regionName = raw.name || raw.regionName || raw.id || 'Region';
      const mode = raw.mode;
      const type = raw.type || raw.regionType || '';

      const componentInstances: FlexipageComponent[] = this.parseRegionComponents(raw);
      const itemInstances: ItemInstance[] = this.parseRegionItemInstances(raw);

      regions.push({
        name: regionName,
        mode,
        type,
        itemInstances,
        componentInstances
      });
    });

    return regions;
  }

  private parseRegionComponents(region: any): FlexipageComponent[] {
    const components: FlexipageComponent[] = [];

    // Components may be under componentInstances, components, or items
    // Each item might directly be a componentInstance or wrap it
    let rawItems: any[] = [];
    const containers = [
      region.componentInstances?.componentInstance || region.componentInstances,
      region.components?.component || region.components,
      region.items?.item || region.items
    ].filter(Boolean);

    if (containers.length > 0) {
      const first = containers[0];
      rawItems = Array.isArray(first) ? first : [first];
    }

    rawItems.forEach((ri: any) => {
      const comp = ri.componentInstance || ri.component || ri;
      const componentName = comp.componentName || comp.name || comp.component || '';
      const identifier = comp.identifier || comp.id || comp.componentId || componentName;
      const componentInstanceProperties = this.parseComponentProperties(comp);
      const visibility = this.parseComponentVisibility(comp);
      components.push({ componentName, identifier, componentInstanceProperties, visibility });
    });

    return components;
  }

  private parseComponentProperties(comp: any): ComponentInstanceProperty[] {
    const props: ComponentInstanceProperty[] = [];

    // Known shapes:
    // - componentInstanceProperties.componentInstanceProperty[] with name/value
    // - properties.nameValuePair[] with name/value
    // - properties.property[] or properties[] with key/value
    const pairs = comp.componentInstanceProperties?.componentInstanceProperty
      || comp.componentInstanceProperties
      || comp.properties?.nameValuePair
      || comp.properties?.property
      || comp.properties
      || [];

    const arr = Array.isArray(pairs) ? pairs : [pairs];
    arr.forEach((p: any) => {
      if (!p) return;
      const name = p.name || p.key || p.propertyName || '';
      const type = p.type || p.valueType || undefined;
      const value = this.extractTextValue(p.value?.stringValue || p.value?.value || p.value || p.propertyValue || p.defaultValue || '');
      if (name || value) {
        props.push({ name: String(name), type: type ? String(type) : undefined, value: String(value) });
      }
    });

    return props;
  }

  private extractTextValue(value: any): string {
    if (!value) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'object') {
      if (value.value) return String(value.value);
      if (value._) return String(value._);
    }
    return String(value);
  }

  private parseTemplate(templateData: any): FlexiPageTemplate {
    if (!templateData) {
      return { name: '', properties: [] };
    }
    const name = typeof templateData === 'string' ? templateData : (templateData.name || templateData.templateName || '');
    const properties = this.parseComponentProperties(templateData.properties || templateData.templateProperties || []);
    return { name, properties };
  }

  private parseRegionItemInstances(region: any): ItemInstance[] {
    const items: ItemInstance[] = [];
    const container = region.itemInstances?.itemInstance || region.itemInstances || region.items?.item || region.items;
    if (!container) return items;
    const arr = Array.isArray(container) ? container : [container];
    arr.forEach((it: any) => {
      let componentInstance: FlexipageComponent | undefined = undefined;
      let fieldInstance: FieldInstance | undefined = undefined;

      if (it.componentInstance) {
        const comp = it.componentInstance;
        componentInstance = {
          componentName: comp.componentName || comp.name || comp.component || '',
          identifier: comp.identifier || comp.id || comp.componentId || (comp.componentName || ''),
          componentInstanceProperties: this.parseComponentProperties(comp),
          visibility: this.parseComponentVisibility(comp)
        };
      }

      if (it.fieldInstance) {
        const fi = it.fieldInstance;
        const fieldInstanceProperties = this.parseFieldInstanceProperties(fi.fieldInstanceProperties || fi.properties || []);
        fieldInstance = {
          fieldInstanceProperties,
          fieldItem: fi.fieldItem || fi.field || '',
          identifier: fi.identifier || fi.id || ''
        };
      }

      items.push({
        componentInstance: componentInstance as any,
        fieldInstance: fieldInstance as any
      });
    });
    return items;
  }

  private parseFieldInstanceProperties(data: any): FieldInstanceProperty[] {
    const props: FieldInstanceProperty[] = [];
    const pairs = data?.fieldInstanceProperty || data || [];
    const arr = Array.isArray(pairs) ? pairs : [pairs];
    arr.forEach((p: any) => {
      if (!p) return;
      const name = p.name || p.key || '';
      const value = this.extractTextValue(p.value?.stringValue || p.value?.value || p.value || p.defaultValue || '');
      if (name || value) {
        props.push({ name: String(name), value: String(value) });
      }
    });
    return props;
  }

  private parseComponentVisibility(comp: any): FlexipageVisibility | undefined {
    const vr = comp.visibilityRule || comp.componentVisibility || comp.componentVisibilityRule;
    if (!vr) return undefined;

    const conditionsContainer = vr.conditions?.condition || vr.conditions || vr.condition || [];
    const conditionsArr = Array.isArray(conditionsContainer) ? conditionsContainer : [conditionsContainer];
    const conditions: FlexipageVisibilityCondition[] = conditionsArr.filter(Boolean).map((c: any) => ({
      leftValue: this.extractTextValue(c.leftValue || c.leftValueReference || c.left || c.field || ''),
      operator: c.operator || '',
      rightValue: this.extractTextValue(c.rightValue || c.value?.stringValue || c.value || '')
    }));

    const logic = vr.conditionLogic || vr.booleanFilter || vr.logic;
    return { conditionLogic: logic, conditions };
  }
}


