import { SalesforceFlexipage, FlexipageRegion, FlexipageComponent, ComponentInstanceProperty, FlexipageVisibility, ItemInstance } from '../parser/FlexipageParser';
import * as xmlbuilder from 'xmlbuilder';

/**
 * FlexiPage Writer - Converts FlexiPage data structure back to Salesforce XML format
 */
export class FlexipageWriter {
  /**
   * Generate XML string from FlexiPage data
   * @param flexi The flexipage to convert
   * @returns XML string formatted for Salesforce
   */
  public generateXML(flexi: SalesforceFlexipage): string {
    // Create root element with namespace
    const root = xmlbuilder.create('FlexiPage', { 
      version: '1.0', 
      encoding: 'UTF-8' 
    });
    
    root.att('xmlns', 'http://soap.sforce.com/2006/04/metadata');

    // Add flexiPageRegions (must come before other elements per Salesforce schema)
    flexi.regions.forEach(region => {
      this.addRegion(root, region);
    });

    // Add masterLabel
    if (flexi.metadata.masterLabel) {
      root.ele('masterLabel', flexi.metadata.masterLabel);
    }

    // Add sobjectType if present
    if (flexi.metadata.sobjectType) {
      root.ele('sobjectType', flexi.metadata.sobjectType);
    }

    // Add template
    if (flexi.metadata.template && flexi.metadata.template.name) {
      const templateEle = root.ele('template', flexi.metadata.template.name);
    }

    // Add type
    if (flexi.metadata.type) {
      root.ele('type', flexi.metadata.type);
    }

    // Generate XML with proper formatting
    return root.end({ 
      pretty: true, 
      indent: '    ',  // 4 spaces for indentation
      newline: '\n' 
    });
  }

  /**
   * Add a region to the XML
   */
  private addRegion(parent: any, region: FlexipageRegion): void {
    const regionEle = parent.ele('flexiPageRegions');
    
    // Add component instances
    region.componentInstances.forEach(comp => {
      this.addComponentInstance(regionEle, comp);
    });

    // Add item instances
    region.itemInstances.forEach(item => {
      this.addItemInstance(regionEle, item);
    });

    // Add mode if present
    if (region.mode) {
      regionEle.ele('mode', region.mode);
    }

    // Add name
    regionEle.ele('name', region.name);

    // Add type
    if (region.type) {
      regionEle.ele('type', region.type);
    }
  }

  /**
   * Add a component instance to the XML
   */
  private addComponentInstance(parent: any, component: FlexipageComponent): void {
    const compEle = parent.ele('componentInstances');

    // Add component name
    compEle.ele('componentName', component.componentName);

    // Add component properties
    component.componentInstanceProperties.forEach(prop => {
      this.addComponentProperty(compEle, prop);
    });

    // Add identifier (if different from component name)
    if (component.identifier && component.identifier !== component.componentName) {
      compEle.ele('identifier', component.identifier);
    }

    // Add visibility rules if present
    if (component.visibility && component.visibility.conditions && component.visibility.conditions.length > 0) {
      this.addVisibilityRule(compEle, component.visibility);
    }
  }

  /**
   * Add a component property to the XML
   */
  private addComponentProperty(parent: any, prop: ComponentInstanceProperty): void {
    const propEle = parent.ele('componentInstanceProperties');
    propEle.ele('name', prop.name);
    
    if (prop.type) {
      propEle.ele('type', prop.type);
    }
    
    // Value can be nested or simple string
    if (prop.value) {
      propEle.ele('value', prop.value);
    }
  }

  /**
   * Add visibility rule to the XML
   */
  private addVisibilityRule(parent: any, visibility: FlexipageVisibility): void {
    const visEle = parent.ele('visibilityRule');
    
    // Add criteria/conditions
    visibility.conditions.forEach(cond => {
      const condEle = visEle.ele('criteria');
      if (cond.leftValue) {
        condEle.ele('leftValue', cond.leftValue);
      }
      if (cond.operator) {
        condEle.ele('operator', cond.operator);
      }
      if (cond.rightValue) {
        condEle.ele('rightValue', cond.rightValue);
      }
    });

    // Add condition logic if present
    if (visibility.conditionLogic) {
      visEle.ele('booleanFilter', visibility.conditionLogic);
    }
  }

  /**
   * Add an item instance to the XML
   */
  private addItemInstance(parent: any, item: ItemInstance): void {
    const itemEle = parent.ele('itemInstances');

    // Add component instance if present
    if (item.componentInstance) {
      const compEle = itemEle.ele('componentInstance');
      compEle.ele('componentName', item.componentInstance.componentName);

      // Add properties
      item.componentInstance.componentInstanceProperties.forEach(prop => {
        this.addComponentProperty(compEle, prop);
      });

      if (item.componentInstance.identifier) {
        compEle.ele('identifier', item.componentInstance.identifier);
      }
    }

    // Add field instance if present
    if (item.fieldInstance) {
      const fieldEle = itemEle.ele('fieldInstance');
      
      // Add field properties
      if (item.fieldInstance.fieldInstanceProperties) {
        item.fieldInstance.fieldInstanceProperties.forEach(prop => {
          const propEle = fieldEle.ele('fieldInstanceProperties');
          propEle.ele('name', prop.name);
          propEle.ele('value', prop.value);
        });
      }

      if (item.fieldInstance.fieldItem) {
        fieldEle.ele('fieldItem', item.fieldInstance.fieldItem);
      }

      if (item.fieldInstance.identifier) {
        fieldEle.ele('identifier', item.fieldInstance.identifier);
      }
    }
  }
}

